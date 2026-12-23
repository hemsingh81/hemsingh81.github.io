---
title: Naksha House · Ch 19 · The morning of six clients
track: The Architecture Atlas
date: 2026-12-23
summary: Six clients, one morning, and Nachiket is alone with the pencil. Everything goes wonderfully, and he even finishes early. Then, on Saturday evening, two bridegrooms are waiting for the same white horse.
guess: B
decide: C
---

This is the last chapter, and it has no new shape. It shows how to choose between all the others. You'll also see how seven shapes live together in one city metro.

## Learning objectives

After reading this page, you'll be able to:

- Choose an architecture in seven steps, from the forces to the first piece.
- Score three candidates with weights, and see which force could change the winner.
- Plan a cheap test for the assumption that worries you most.
- Combine several shapes in one system, and name the cost of each seam between them.
- Lead an architecture review in 75 minutes, and answer the architecture question in an interview.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Nachiket meets six small clients in one morning. Each goes home with a drawing. On Saturday, a stable has promised its only white mare to two weddings. Then the team sees that all six drawings are the same.

**He had chosen the shape first, and looked for reasons afterwards.** The facts that he needed were all in his notebook.

The method turns this round, and forces come first. Now the six clients get six different answers. One buys a product, and one builds nothing.

This card sums up the shape. It's a way of choosing, not a way of building.

| Card | From forces to a choice |
|---|---|
| What it is | Forces, three candidates, weights and marks, a cheap test, a decision record, exit signs |
| Best for | Any choice that takes more than a few weeks to undo |
| Avoid it when | You can undo the choice this week, or something is on fire right now |
| Time it takes | Half a day for a small system, plus one to five days for the test |
| Who takes part | The client, the people who'll run it, and one person who doubts |
| Hard part | Not drawing in the first ten minutes |

> **Related tracks:** [The weighted matrix, in depth](#ea-build-buy/h-the-weighted-decision-matrix-and-why-weights-come-first) · [Real systems with several patterns](#dp-selection-matrix/h-how-real-architectures-combine-patterns) · [Review checklist to copy](#ea-templates/h-21-architecture-review-checklist) · [The system design interview](#sd-interview-framework)

## Words you need

These words belong to choosing. You know the shapes already.

| Word | Simple meaning |
|---|---|
| Force | A fact that pushes the design in one direction, such as "no signal at the pump" |
| The boring one | The candidate with the least new technology. Sometimes it's "change nothing" |
| Weight | How much a force counts, from 1 to 5. You set it before you give marks |
| Veto | A mark so low on an important force that the sum doesn't matter |
| Spike | A small, quick test that answers one risky question. You throw the code away |
| ADR | Architecture decision record: one or two pages about one choice and its reasons |
| Exit sign | A number that tells you to look at the decision again |
| Seam | The place where two shapes meet. Data must cross it |

## 1 · The client at the door

We begin with an empty office and one very clean table.

**Monday, 09:40. Naksha House, Bhopal.**

The other five are at Nagar Metro, a city railway that wants a new ticket system. They'll be there all week. On the table lie the flat carpenter's pencil, six envelopes, and six forms from Maitreyi, who looks after quality. Nachiket Pathak, the junior architect, is a little afraid of the pencil.

At ten, the first client comes from **Nadi Suchak**, the river office. "We measure how high the river is," she says. "The schools and the bus company must know it. Now the radio wants it too, and each month there's somebody new."

Nachiket asks questions for almost a quarter of an hour. Then he draws. "That's exactly it," she says, and shakes his hand with both of hers.

After that, the clients come every half hour.

**10:30.** The owner of **Baraat Ghodi** rents horses for weddings. A bridegroom rides to his wedding on a decorated mare, and everybody wants the white one, Chandni. The owner carries a saddle with silver flowers. He puts it on the sixth chair, the one that isn't safe.

"It's beautiful!" says Nachiket. "Which horse wears it?"

"That," says the owner, "is a sad story." Then he explains his problem. "We've got three stables. When one of them books a horse, the others must know."

**11:00.** The leader of a choir, **Sur Sangam**, talks very quietly. "Each Thursday, I must know who's coming."

**11:30.** The manager of **Chandan Inns** wants her own payroll program. "When a salary rule changes, all four hotels must know."

**12:00.** An archivist from **Purana Kagaz** has 48,000 old maps. "A computer must read them all," he says. "And somebody must know when a map is ready."

**12:30.** The head of **Pani Mistri** sends mechanics to repair hand pumps in villages. "Half of the paper forms get wet," he says. "The office must know what was repaired."

At 12:50, Nachiket closes the sixth envelope. He's ten minutes early. And he's a careful student: his notebook has all the facts.

| Client | What the notebook says |
|---|---|
| Nadi Suchak, river | 38 gauges, one value every 10 minutes = 5,472 a day. 11 listeners, about one new each month |
| Baraat Ghodi, horses | 9 mares, 1 white. 3 stables. 640 weddings a season, 4 promised twice. One nephew who programs at weekends |
| Sur Sangam, choir | 45 singers, one rehearsal a week. They already have a phone group |
| Chandan Inns, hotels | 4 hotels, 86 staff. Salary rules change with the law. No developers |
| Purana Kagaz, maps | 48,000 maps, about 6 computer minutes for each. Once, within 10 weeks |
| Pani Mistri, hand pumps | 140 mechanics, 5,200 pumps. "No signal at every third pump, we think" |

He has filled in Maitreyi's forms, too. These are three of the lines.

| When... | The system must... | Measured by... |
|---|---|---|
| a river gauge stops sending | tell somebody | within 30 minutes |
| two stables book Chandni for the same evening | promise her to one family only | 0 double promises in 1,000 tries |
| a mechanic stands at a pump without signal | keep the form | 0 forms lost in a month |

Nachiket carries the six envelopes down past the bicycles, like a waiter with six soups. "The best Monday of all," he tells the bicycle mechanic.

**Your guess.** On Saturday, two bridegrooms will wait for one horse, and it won't be the only trouble. What's the real cause?

- **A.** He had half an hour for each client, and nobody can understand a system so quickly.
- **B.** He had his answer before he had the question, and then he found reasons for it.
- **C.** The clients told him what they wished for, but not the facts that he needed.

## 2 · The shape, drawn slowly

When Gargi Vishwakarma, the founder, chooses, it looks like a feeling. It's a method with seven steps.

```mermaid
flowchart TD
  f["1. Forces<br/>five at most, each with a number"]
  c["2. Three candidates<br/>one is the boring one"]
  s["3. Weights, then marks"]
  t["4. Cheap test<br/>of the weakest assumption"]
  a["5. Decision record"]
  e["6. Exit signs"]
  b["7. Build a thin first piece"]
  f --> c --> s --> t --> a --> e --> b
  t -- "the test failed" --> c
  e -- "a sign appears" --> f
```

- **Forces** are facts that push the design. "Modern" isn't one. "No signal at every third pump" is.
- **Three candidates** must really differ. The boring one means: change nothing, buy it, or one plain program.
- **The cheap test** asks, "What must be true for the winner to work?" A failed test is good news, because it came before the building.

Why the boring one? New technology costs learning, night calls and surprises. In a well-known essay, Dan McKinley says that a company has only a few "innovation tokens" to spend. So the new thing must beat the boring thing.

### One request, step by step

The "request" is again one wish. This is how the first half hour with the horse owner should go.

```mermaid
sequenceDiagram
  participant O as Horse owner
  participant A as Architect
  participant P as Paper
  O->>A: All three stables must know
  A->>O: What went wrong last time?
  O->>A: Two families, one mare
  A->>P: Force 1, one mare has one promise
  A->>O: Who is on the phone while you decide?
  O->>A: The family. They won't wait
  A->>P: Force 2, an answer in 10 seconds
  A->>O: Who repairs it on a Sunday?
  O->>A: My nephew
  A->>P: Force 3, one weekend programmer
  A->>O: I'll draw nothing today. May I come and look?
```

"What went wrong last time?" turns the owner's wish into a force. And the pencil writes words, not boxes.

### Its rules

Five rules keep it honest.

1. **Forces before boxes.** If there's a box on the paper before there's a number, start again.
2. **Always the boring one,** with honest marks. It often wins.
3. **Weights before marks.** If you set them later, you'll bend them until your favourite wins.
4. **Write the pass line before the test.** Otherwise, every result looks fine.
5. **Without an exit sign, it isn't finished.**

### Its family

These relatives help with the same job.

- **Light ATAM**, from [chapter 1](#atl-c01): how to find and rank the forces. This chapter begins where that one ends.
- **RFC**, a "request for comments": the same thinking, sent round in writing. See [ADRs and RFCs](#ea-adr-rfc).
- **Architecture kata**: practice with an invented client. The [scenario banks](#atl-scenarios-1) work well for this.

## 3 · The day it went wrong

For two days, nothing happened at all.

### Why it looked right

This is the morning through Nachiket's eyes.

- The first client was a real success. He'd asked, he'd listened, and his drawing fitted. **Events**, which means parts that announce what happened, are right for a river with 11 listeners.
- Then each new client said the same words: "...must know".
- He'd learned in [chapter 8](#atl-c08) how to do events well. His sheet had a box for failed messages, and an alarm for silence.

### What happened

This is the rest of the week.

| Time | What happened |
|---|---|
| Wed 15:10 | The choir leader phones. "What's a broker? Is it a person? Does he sing?" |
| Thu 11:00 | Chandan Inns cancels its meeting with a seller of payroll software. "We're building with messages now" |
| Thu 17:00 | The nephew has worked three nights. All three stables have the new system. The list of lucky wedding days came out today, and every phone is ringing |
| Fri 18:30 | Pani Mistri asks why each hand pump must send its water level to the bus company |
| Sat 18:50 | Two bridegrooms, two brass bands, about 300 guests, and one white mare |

The choir's sheet had this sentence: *If a singer is silent for ten minutes, the alarm wakes the person on call.* The leader had read it several times. "But my basses are silent for eleven minutes," she said. "That's how the piece is written."

### The war room

It was a phone group with a horse on its picture.

```plaintext
#baraat-help                                           Saturday

old-town      18:52  groom is here. band is here. where is Chandni?
lake-road     18:53  in front of our groom. she looks lovely
old-town      18:53  OUR groom. I've got a green tick for Chandni
lake-road     18:54  so have I
nephew        18:55  both ticks are real. each stable saved its own promise
nachiket.p    18:57  in the end, all stables will know
old-town      18:58  in the end of what? the wedding is at eight
nephew        19:04  I've sent a correction event
old-town      19:05  thank you. the horse hasn't read it
tukaram.s     19:06  how many other evenings have two promises?
nephew        19:11  nine with this one, out of 74 bookings. all for Chandni
owner         19:12  I've got eight more mares. all brown. nobody wants brown
nachiket.p    19:14  I think I have to phone five more people
```

Both weddings were on the same road. So the two families did something that no system had planned. They walked together, and each groom rode half of the way. On some photos, the wrong man is on the horse.

### You decide

It's 19:14. Five more envelopes are out there. What does Nachiket do?

- **A.** Repair the stable first. Then correct each of the other drawings when its owner complains.
- **B.** Ask Gargi to choose all six shapes tonight, because she's seen many more systems.
- **C.** Call back all six drawings now. Then collect the forces, and compare three candidates for each.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** It's polite, and it's too late each time. The hotels have already cancelled their meeting. A client who trusts you complains last.

**B.** Her answers would be better, but nobody would know why. A right answer without reasons can't be checked or repeated.

**C.** This is the best choice. It costs six phone calls and some pride. The river's drawing may even survive.

</details>

## 4 · Finding the cause

On Monday, everybody is back. Nobody is angry. Lopamudra Basu, the data architect, has brought sweets. Tukaram Shinde, from operations, has hay on his jacket.

### Step 1 · Follow the mare

They begin with the log of the two stables that had promised Chandni.

```plaintext
stable      time       what
Lake Road   Thu 19:02  promised  Chandni, Sat evening, family A   sent, waiting
Old Town    Thu 19:06  promised  Chandni, Sat evening, family B   sent
Old Town    Thu 19:13  received  Chandni, Sat evening, family A   too late, set aside
```

- The first message needed 11 minutes, because the line at Lake Road was weak. In between, the screen in Old Town still said "free".
- The box for failed messages held 9 of them. The drawing had shown this box. It hadn't shown a person.

Events tell what has *already* happened. They can't ask, "May I?"

"For one mare, one place must decide," says Nachiket slowly. "I said that myself, in the forest. About a seat in a theatre."

So he knew the shapes. What was missing?

### Step 2 · Hold the six sheets against the window

The bicycle mechanic has come up with the tea. He puts one sheet on another and holds them against the light.

"That's nice," he says. "You only need one."

It's the same drawing, six times: 8 boxes in the same places. Only the names differ. Maitreyi Joshi goes through all 48 boxes with one question: "Which line on the form is this box for?"

The river has a reason for all 8. The maps have 4, the horses and the pumps 3 each, the choir and the hotels 1 each. That's 20. The other 28 of 48 boxes, or 58%, answer a question that nobody had asked.

### Step 3 · Read the notebook with a clock

Nachiket writes the time beside each note. So they can compare two moments: the first box, and the fact that should've decided the shape.

```mermaid
xychart-beta
  title "Minute of the first box, and minute of the deciding fact"
  x-axis ["River", "Horses", "Choir", "Hotels", "Maps", "Pumps"]
  y-axis "Minute of the talk" 0 --> 16
  line [14, 6, 4, 3, 2, 1]
  line [9, 11, 8, 12, 10, 7]
```

- The line that falls from 14 to 1 is the first box. The other is the deciding fact.
- For the river, the fact came first. For all the others, the box did.

### Red herring: "Half an hour was too short"

This is what everybody thought, even the clients. Six systems in three hours sounds impossible.

But on average, the deciding fact was on paper after 9.5 minutes. The latest came at minute 12. He used the rest of the time to explain his drawing. **Ruled out.** Two hours would've given him a longer explanation. And the clients did tell him the facts. They're all there, in his own writing.

### The root cause

**He chose from the solution, not from the forces.**

After the river, he had a drawing that he loved. From then on, he didn't ask, "What does this client need?" He asked, "Where does my drawing fit?"

Four things followed.

1. **The same words hid different needs.** "Must know" meant *tell many* for the river, *decide once* for the horses, and *count to 45* for the choir.
2. **Facts arrived too late.** A fact that comes after the drawing rarely changes it.
3. **There was nothing beside it.** One candidate alone always looks good.
4. **Nobody else looked.** Six envelopes left the house, and no second person had looked at them. That's a fault of the house, not of Nachiket.

The horse owner has come to collect his saddle. Gargi looks at it for a while. "Which horse wears it?" she asks.

"None of the nine," he says. "My grandfather saw it at a fair, and he bought it at once. *Then* he looked for a horse that it fits." He lifts it from the chair. "We've been looking for 41 years."

Nobody says anything. Nachiket turns his notebook to a new page.

## 5 · The better shape

"Measure the horse first," he writes at the top. Then he picks up the telephone.

### Phase A · Stop the pain

These things happen between Saturday night and Tuesday.

| Action | Side effect |
|---|---|
| The stables go back to one paper book in Old Town, with one phone number | Two people answer calls until ten at night |
| For the other 8 evenings, one family gets Chandni. The other gets a brown mare and half of the money back | It costs ₹38,000, illustrative. One bride likes the brown one more, "because she has kind eyes" |
| Nachiket calls all six clients himself and takes the drawings back | Six difficult calls. The choir leader laughs for a long time |
| No drawing leaves the house without its forces and a second person's name | Two other clients must wait a week |

### Phase B · Change the shape

First comes the whole method for the horses. The other five clients follow in short.

**1. Collect the forces.**

Nachiket sits next to the stable's phone for two hours and says nearly nothing. Then the owner and he write down five forces, and the owner sets the weights. They're in the program below.

Six questions help in any first talk. What went wrong last time? What must never happen? What changes most often? How much comes in the busiest hour? Who runs it? What do you have already?

**2. Find three candidates.**

- **The boring one:** one paper book, one phone number, one person who decides.
- **One small app:** one program and one database. All three stables open the same page.
- **Events:** each stable keeps its own copy and tells the others. That's last week's drawing.

**3. Give marks, and check how strong the result is.**

Marks go from 1 (it fails) to 5 (it fits well). This program multiplies them by the weights. Then it moves each weight up and down by two steps, but stays between 1 and 5. It reports when another candidate wins.

```python
FORCES = {"one promise": 5,         # 0 double promises
          "answer in the call": 4,  # within 10 seconds
          "one weekend coder": 4,   # at most 2 hours a week
          "works offline": 3,       # Lake Road loses its internet
          "ready in 4 weeks": 4}    # the season has started
MARKS = {"paper book": [4, 2, 5, 4, 5],
         "small app":  [5, 5, 4, 2, 4],
         "events":     [1, 5, 1, 5, 2]}

def sums(weights):
    return {name: sum(w * m for w, m in zip(weights, marks))
            for name, marks in MARKS.items()}

base = list(FORCES.values())
result = sums(base)
winner = max(result, key=result.get)
print(result, "->", winner)

for i, force in enumerate(FORCES):
    for step in (-2, 2):
        changed = base.copy()
        changed[i] = min(5, max(1, base[i] + step))
        new = sums(changed)
        if max(new, key=new.get) != winner:
            print(f"{force}: {base[i]} -> {changed[i]} gives", new)

# {'paper book': 80, 'small app': 83, 'events': 52} -> small app
# answer in the call: 4 -> 2 gives {'paper book': 76, 'small app': 73, 'events': 42}
# works offline: 3 -> 5 gives {'paper book': 88, 'small app': 87, 'events': 62}
```

- **Events are out by veto.** They have a 1 on the most important force.
- **83 against 80 is a draw.** With rough marks, a few points say nothing.
- **Two forces can change the winner.** Both ask the same thing: does each stable really get an answer while the family is on the phone? So the score shows you what to test.

**4. Test the weakest assumption.**

The **spike** takes a day and a half to build, and runs for three evenings beside the paper book. They write the pass lines first: 95 of 100 tries are answered within 10 seconds, and 1,000 races give 0 double promises. In a race, two stables ask for the same mare in the same moment.

The rule for the mare isn't in the program. It's in the database, as a key that can exist only once.

```sql
CREATE TABLE booking (
  horse   text NOT NULL,
  day     date NOT NULL,
  slot    text NOT NULL,           -- morning or evening
  stable  text NOT NULL,
  family  text NOT NULL,
  PRIMARY KEY (horse, day, slot)   -- one mare, one promise
);
```

A short script runs the race 1,000 times. Each time, exactly one stable gets a yes. So the mare passes.

The internet doesn't. In three evenings, 57 of 61 real tries get an answer in time. That's 93.4%, under the line. All four misses are at Lake Road, between seven and eight. That's when the wedding hall next door fills up, and its guests share the same mast.

So the design changes. Lake Road gets a second SIM card from another network. If there's still no answer, the stable writes a paper slip: *Not promised yet. We'll call you within 20 minutes.* The next three evenings bring 58 of 59, or 98.3%.

One trap is left: the promise is saved, but the answer gets lost on the way. Then Lake Road asks again. The app sees the same stable and the same family, and says "yes" again, not "taken".

**5. Write the decision record.** You'll find it in [the project section](#h-use-it-in-your-own-project).

**6. Set the exit signs.** For example, more than 1 call in 20 ends with a slip for a whole month.

**7. Build a thin first piece.** The first version can only promise Chandni. The brown mares stay in the paper book for two more weeks.

**And the other five.** Each gets the same steps, in short. Each also phones somebody who already lives with the shape.

*The river.* The loudest force is the growing list of listeners. The boring one needs a program change for each. **Events** win, so this drawing stays. The test: Tukaram pulls out a plug. The alarm comes after 21 minutes, and 30 were allowed. The exit sign: a listener must *answer*, not only hear.

*The choir.* 45 people, one question a week. They **build nothing**. Each Tuesday, the leader puts a poll into the phone group that exists already. The exit sign: they begin to sell tickets.

*The hotels.* The law writes the salary rules, so nothing here is special. The boring one is to go on by hand. They **buy** a payroll product. The test: 22 payslips, old and new side by side. Three differ, and each is explained. Kadambari Kulkarni of Vetan has a tip: before you sign, try to take all your data *out*. The exit sign: more than two rules of their own that the product can't handle.

*The maps.* The work comes only once. 48,000 maps at 6 minutes are 4,800 computer hours. The boring one, the office computer, needs 200 days, and there are only 70. They choose a **pipeline** of steps that can each be repeated alone, on 20 rented machines for 10 days. The test takes the 500 *ugliest* maps. The software reads only 71% of the old place names, and the pass line was 80%. So archivists check each name that it isn't sure about. The exit sign is a date: then all machines are deleted.

*The hand pumps.* The loudest force is the missing signal. In the test, a simple web page, the boring one, can't send at 31 of 84 pumps, or 37%. They choose a **local-first** app: the form is saved on the phone, and sent later. It stays simple, because each form has only one author. The exit sign: two people need to edit the same form.

> **Wait, why this?** The hotel manager asks: *"You're the expert. Can't you just tell me the answer?"*
>
> **Reasons and costs** (Nachiket, this time):
> - **I did.** My answer was quick and wrong, and neither of us could see it.
> - **You need the reasons.** When the law or your hotels change, the paper tells you what to check.
> - *When the other option is better:* the choice can be undone in a few days. Then take the boring one, start, and look at it in a month.

### The design after

Here's the small system that guards Chandni.

```mermaid
flowchart TD
  s1["Old Town,<br/>Bypass Road"]
  s2["Lake Road<br/>two SIM cards"]
  app["One small app<br/>ask, promise, cancel"]
  db[("One database<br/>key: horse, day, slot")]
  slip["Paper slip<br/>not promised yet"]
  s1 --> app
  s2 --> app
  s2 -- "no answer in 10 seconds" --> slip
  slip -- "call back in 20 minutes" --> app
  app --> db
```

- One place decides, even when the program has a fault.
- The slip is part of the architecture. It says what isn't promised yet.

### Did it work?

Three months later, the horse app has 214 bookings and **0 double promises**. The events version had 9 in 74. This is the whole morning: six clients, six answers.

| Client | The right answer | What they have now |
|---|---|---|
| River | Event-driven | 14 listeners |
| Horses | One app, one database | One mare, one promise |
| Choir | Build nothing | A poll, 4 minutes a week |
| Hotels | Buy | 86 of 86 payslips right |
| Maps | Pipeline | All 48,000 done, 6 days early |
| Hand pumps | Local-first | 0 forms lost in a month |

**What got worse.** Nachiket needs two visits for each client now, so he meets two on a Monday, not six. And once, on a Sunday, the horse app was away for 40 minutes, and all three stables lived on paper slips.

### Seven shapes in one metro

"Do real systems have just one shape?" asks Nachiket. "Come and see," says Gargi.

Nagar Metro has 3 lines, 31 stations, 372 gates and 620,000 trips a day. Dhananjay Rao, who looks after speed and cost, does the sum. Two taps for each trip are 1,240,000 taps a day. The busiest hour has 12% of them, or 148,800. That's **41 taps a second** for the whole city.

"One tidy program can do that," he says. "Look for other forces."

```mermaid
flowchart TD
  rider["Traveller<br/>card or phone"]
  gate["372 gates<br/>decide alone"]
  line["Line server<br/>one for each of 3 lines"]
  ev["Trip events"]
  core["Fare core<br/>one program, inner walls"]
  q["Queue and workers<br/>top-ups, receipts"]
  pay["Payment provider<br/>bought"]
  lake[("Lakehouse<br/>planning, finance")]
  web["Web pages<br/>balance, timetable"]
  rider -- "tap" --> gate
  rider --> web
  gate -- "signed taps" --> line
  line -- "blocked list" --> gate
  core -- "prices, blocked cards" --> line
  line --> ev
  ev --> core
  ev --> lake
  web -- "balance" --> core
  web -- "top up" --> q
  q --> pay
  q -- "paid" --> core
```

Each part got its shape from one loud force.

| Part | Shape | The force that decided |
|---|---|---|
| Gates | [Edge](#atl-c15) | A gate must open in 300 milliseconds, also when the network is gone |
| Line servers | [Stamps, or cells](#atl-c10) | A bad release may stop one line, never all three. So the lines are updated one by one |
| Trip events | [Event-driven](#atl-c08) | Fares and planners both listen today, and crowd screens come next |
| Fare core | [Modular monolith](#atl-c04), with [ports](#atl-c03) around the fare rules | 60 fare rules, changed four times a year, by one team |
| Top-ups and receipts | [Web-queue-worker](#atl-c06) | The payment provider is sometimes slow, and nobody may pay twice |
| Planning and finance | [Lakehouse with one path](#atl-c16) | Two departments, one number for Tuesday |
| Pages for travellers | [Server-rendered](#atl-c13) | People look for ten seconds, often on old phones |

- Card payments are **bought**. There are no microservices. For 26 people in four teams, seven shapes are already a lot.
- The gates, one line server and the fare core come first. The rest waits until its force is real.
- Trips show where a person lives and works. So no part keeps real card numbers, and old trips lose their link to a person.

### What the seams cost

"The boxes are cheap," says Dhananjay. "Look at the arrows." At each **seam**, one side knows something a little later than the other.

| Seam | What can go wrong | What they pay for it |
|---|---|---|
| Gate to line server | The gate's list of blocked cards is up to 15 minutes old | A few free rides, accepted in writing |
| Line server to fare core | Taps arrive late, twice, or in the wrong order | A number on each tap, an outbox, and fares that can be worked out again |
| Tap in without tap out | Nothing happens, and nobody notices | A clock: after 4 hours, a rule closes the trip |
| Web page to worker | The money is taken, but the balance isn't there yet | One number for each payment, so a repeat is harmless. An honest text, *on its way*, and a nightly check with the provider |

So a seam needs a contract, an owner, a test, and the longest silence that's still normal. **Add a shape only when its force is louder than the cost of its seam.**

### A review in 75 minutes

On Wednesday, the metro's plan gets its review, and Nachiket leads it. Everybody has had the two-page paper for two days.

| Minutes | What happens |
|---|---|
| 0 to 5 | Which decision do we need, and who makes it? |
| 5 to 15 | The author shows the forces and one diagram. Nothing else |
| 15 to 20 | Silence. Everybody writes questions on cards |
| 20 to 50 | Walk through three stories, ten minutes each: a normal day, a broken part, a change |
| 50 to 60 | Sort what you've found: risk, trade-off, or not a risk |
| 60 to 70 | Decide: go, go with conditions, or come back |
| 70 to 75 | Each condition gets a name and a date |

Four rules help.

- **Talk about the paper, not the person.** Ask, "What happens when...?"
- **Don't design in the room.** The author does that later.
- **The most senior person speaks last.**
- **Give roles:** author, leader, writer, and one person who doubts.

For each box, Nachiket asks, "Which force is this one for?" At the eighth shape, the room is quiet. It's an AI agent that plans your journey. The metro has three lines, and they meet at one station. The box goes onto a list for next year.

After 74 minutes, the decision is "go, with two conditions". Run one gate for a whole day without a network. And practise closing one line server while the other two run.

## 6 · Same shape, five other places

How much of the method you need changes from place to place.

### Scenario 1 · Science: one night of X-ray pictures

A research centre makes X-ray pictures at night, 1.2 terabytes each time. The computers for the analysis are at a university 300 km away. The line is sold as 500 megabits a second, so sending should take 5.3 hours.

The method fits, because the choice is expensive. The riskiest assumption is the line. So the spike sends one real night. The measured speed is 140 megabits a second. That's 19 hours. But the next night of pictures begins only ten hours later.

What you change: another candidate wins. A few machines beside the instrument throw away the empty pictures, and only 15% travels, in under 3 hours.

What to watch: test with real data. A file full of zeros may be compressed on the way. Then the line looks faster than it is.

### Scenario 2 · Embedded: the parking meter that lives twelve years

A company builds 6,000 parking meters. Each has a small processor, a battery and a coin slot.

Here, nearly every decision is a **one-way door**, which means that you can't take it back. So the cheap test may cost more. They build 20 meters by hand and leave them in the rain for eight weeks.

The candidates are one simple loop, a small operating system with separate tasks, and a ready module. The loop is the boring one. In the test it loses coins, because it can't count while the radio is sending. Each repair makes the loop harder to read. The small operating system wins.

What to watch: write exit signs for the *supplier*, too. When does the chip go out of production?

### Scenario 3 · Start-up: a coach in your pocket

Two founders build a phone app that reminds people to stretch. They have 40 test users and money for seven months.

One hour of the method is enough. They write three forces: we don't know what people want, we're two, and we change something every day. All three point to the boring one: a single program and one database.

What you change: the biggest risk isn't technical. So the spike has no code. One founder sends the reminders by hand to 10 people for a week. By Thursday, seven have asked her to stop.

What to watch: keep one page with exit signs, such as "we hire a third developer".

### Scenario 4 · Bank: forty teams, forty favourites

A large bank has 40 software teams. In three years, they've chosen 9 databases, 6 message systems and 4 ways to log in. Nobody can look after them all.

The method moves up one level. A small group collects the forces that most teams share. Then it prepares two **paved roads**, which are ready shapes with login, logging and backup inside.

What you change: only a team that leaves the road writes a full record, with the road as its boring candidate.

What to watch: count how many teams leave, and ask why. If 15 of 40 do, the road is in the wrong place.

### Scenario 5 · Live radio: the silence at nine o'clock

At 21:00, a radio station goes silent in the middle of a concert. 90,000 people listen to nothing. An engineer who loves this chapter writes on a new page: *Forces. Candidates. Weights.*

**Here the method looks right, and it's wrong.** The first job is to bring back the sound. A scoring table needs calm people and an hour. A silent radio has neither.

The better choice was made months ago: a page on the wall. Switch to the second transmitter. If that fails, play the recorded music.

The method comes back the next morning. First stop the pain, then choose the shape.

## 7 · A new page in the Atlas

**A Monday, some months later, 17:00. Naksha House.**

Yashoda Nair from the libraries, the very first client, sits at the long table. Her cardboard clock is still on the shelf. The plastic rooster stands on the jar. The parrot wishes everybody a happy Diwali, in the wrong month. The horse owner has brought the saddle again, as a present. He can't look at it any more.

"What do we do with a saddle that fits nobody?" asks Lopamudra.

Tukaram measures it with his hands. Then he measures the sixth chair, the one that has never been safe. Ten minutes and two screws later, he sits down, very carefully. It holds. It's the best seat in the house.

"He measured first," says Nachiket.

Then there's a voice behind them, a little rough. *"...and now the river. At the old bridge it's 3.2 metres, and calm."*

It's the old radio. After all this time, it works. And its news comes from 38 gauges, through a drawing that Nachiket made.

Tukaram looks for his handkerchief.

"I've got a question," says Yashoda after a while. "How many of your shapes does a library need?"

Nachiket opens his mouth. "It depends," he says.

He reaches for his pocket, and then he sees the jar. There are 318 rupees in it, one key, and a receipt in three copies. There's no room for another coin.

"Then you'll have to finish your sentences now," says Gargi. "For ever."

He thinks for a moment. "It depends on what hurts," he says. "If nothing hurts, none. If one thing hurts, one shape, and a small one. And if you can't tell me what hurts, I shouldn't draw yet."

Maitreyi takes the paper label off the jar. *IT DEPENDS. ₹1.* She crosses out the price, and adds one word. Now it says: ***IT DEPENDS ON...***

Gargi opens the Atlas at the last full page, and Nachiket writes.

> *Measure the horse before you buy the saddle. Write the forces before the boxes. Put the boring one on the table, and let it win if it can. Test what you're least sure of. Then write down what would change your mind.*
>
> *Costs: half a day, one favourite idea, and sometimes six phone calls.*

He gives the flat pencil back. Gargi takes a small saw from the drawer, cuts the pencil in two, and gives him one half.

"May I borrow the book?" asks Yashoda. "I'd like to put it into the main library, for everybody."

"It isn't finished," says Gargi. She turns the page. The next one is empty, and so are all the ones behind it. "New shapes will come. And some of ours will turn out to be wrong."

"Then I'll put a chair beside it," says Yashoda. "And something to write with."

So that's where it is. You go up the wide stairs, past the opening hours, and they're right. The book lies open at an empty page. Next to it lies the other half of a carpenter's pencil. Someone has already written the first three words, very lightly, so that you can begin:

*It depends on*

**→ Next: [The shape cards](#atl-cards), and then two banks full of new clients: [business software](#atl-scenarios-1) and [everything else](#atl-scenarios-2)**

## When to choose it, and when not

The first table tells you how much of the method you need.

| Sign | Points to the full method | Points to something else (which) |
|---|---|---|
| The choice takes months to undo | Yes, with a real spike | |
| Somebody already has a favourite | Yes. Put it beside the boring one | |
| You can undo it this week | | Take the boring one, and look in a month |
| Something is broken right now | | A prepared page for emergencies. Choose tomorrow |
| Nobody knows if people want it | | A test with ten real users, without code |
| Every company has the same need | | [A product](#ea-build-buy) |

The second table is the whole course on one page. It gives you a *first* candidate. You still need two others.

| The loudest force | First candidate |
|---|---|
| It's small, or nobody knows yet | [One plain program, one database](#atl-c03) |
| Many rules, and a mistake hurts | [A core with ports](#atl-c03) |
| One to four teams in one program | [Modular monolith](#atl-c04) |
| Other people want to add parts | [Plug-in](#atl-c05) |
| Heavy work of very different sizes | [Queue and workers, pipeline, batch](#atl-c06) |
| Many teams must release alone | [Microservices](#atl-c07) |
| Many listeners who don't depend on each other | [Events](#atl-c08) |
| Thousands change the same thing in a second | [Actors, or space-based](#atl-c09) |
| One fault must never reach everybody | [Cells](#atl-c10) |
| Many customers, one product | [Shared tenants with limits](#atl-c11) |
| Many old systems with many owners | [Contracts, and an integration hub](#atl-c12) |
| People read and leave, on slow phones | [Pages from the server](#atl-c13) |
| Work must go on without signal | [Local-first](#atl-c14) |
| A decision can't wait for the network | [Edge](#atl-c15) |
| Many questions about the same facts | [Lakehouse with one path](#atl-c16) |
| Messy language comes in | [A fixed workflow with a model inside](#atl-c17) |
| People use it, and it must change | [Small moves with a way back](#atl-c18) |

**The first signs that you've stopped choosing and only repeat:**

- Your last three designs have the same boxes in the same places.
- The boring candidate always loses, or it's described so badly that it can't win.
- Nobody has looked at an exit sign for a year.

The next step: give a colleague only the forces. See what she draws.

## Use it in your own project

You can do this next Monday, with paper and four people.

1. Pick one open decision. Write three to five forces, each with a number.
2. Let the client set the weights, before anybody names a technology.
3. Write three candidates. Begin with the boring one, and describe it kindly.
4. Give marks together. Look for a 1 on a heavy force, and change the weights.
5. Write one sentence: "This only works if..." Test it within five days, with a pass line.
6. Write the record, with an exit sign that has a number.
7. Hold your last six designs against a window.

Here's the record of the stable, ready to copy.

```markdown
# ADR-0001: One small app and one database for all horse bookings

Status: accepted. Decided by: the owner and the nephew, with Naksha House

## Context
9 mares, 3 stables, 640 weddings a season. Everybody wants the white mare.
A family waits on the phone, so the answer must come within 10 seconds.

## Candidates (best possible sum: 100)
Paper book 80, small app 83, events 52 and a veto on "one promise".

## Test
1,000 races, 0 double promises. Answers in time: 57 of 61, line missed.
With a second SIM card at Lake Road: 58 of 59.

## Decision
One app, one database. The key (horse, day, slot) exists only once.
Without an answer, the stable writes a slip and calls back within 20 minutes.

## Consequences
+ One mare, one promise, even if the program has a fault.
- If the app is away, all three stables work with slips.

## When we look again
More than 1 call in 20 ends with a slip for a month, a second owner, or the nephew leaves.
```

This check is the mechanic's window, as code. It finds boxes without a force. It also looks for the boring candidate and the exit sign.

```python
import re

def problems(d: dict) -> list[str]:
    found = []
    if len(d["candidates"]) < 3 or d.get("boring") not in d["candidates"]:
        found.append("needs 3 candidates, one of them boring")
    for force, measure in d["forces"].items():
        if not re.search(r"\d", measure):
            found.append(f"force '{force}' has no number")
    for box, force in d["boxes"].items():
        if force not in d["forces"]:
            found.append(f"box '{box}' answers no force")
    if not re.search(r"\d", d.get("look_again", "")):
        found.append("no exit sign with a number")
    return found

choir = {"candidates": ["events"],
         "forces": {"who comes": "45 answers a week"},
         "boxes": {"list": "who comes", "broker": "", "silence alarm": ""}}

for line in problems(choir):
    print(line)
# needs 3 candidates, one of them boring
# box 'broker' answers no force
# box 'silence alarm' answers no force
# no exit sign with a number
```

It can't tell you if a force is *true*. For that, you need a client.

These tools can help. Features change, so check the current docs.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| A quick spike | A small test subscription with an end date | Docker Compose, SQLite | A shared sheet and three phones |
| Watch an exit sign | Azure Monitor alerts | Prometheus, Grafana | One person counts each month |

## In plain English

It's Monday morning at the doctor's. The first patient has a cough. The doctor listens to his chest, and gives him a good cough syrup. "Doctor, you're wonderful," says the man.

The second patient has a broken toe. She couldn't sleep, she says. The man with the cough couldn't sleep either, thinks the doctor. She gets cough syrup.

By noon, six people have the same bottle. One of them came only to repair the lamp.

It's good syrup. That's what makes it dangerous. A bad medicine would've been noticed at ten o'clock.

A good doctor looks at the toe before she opens the cupboard. And she says, "If it still hurts on Friday, come back." That's an exit sign.

**Where this example does not fit:** a body tells you quickly when the medicine is wrong. Software can stay polite for years. So you need numbers that somebody really looks at.

## How to use this in an interview

The question is nearly always: **"Design a system for X."**

**Things to say**, with a plan for 45 minutes:

1. **Minutes 0 to 5, forces.** "What must never happen, and what changes most often? I heard three forces. Please correct me."
2. **5 to 10, sums.** "That's 41 taps a second. So size won't decide this."
3. **10 to 20, candidates.** "The boring option is one program with one database. Let me check if that's enough."
4. **20 to 35, drawing.** "I choose B, and I pay with slower reports. Here two shapes meet, so I need a contract."
5. **35 to 45, trouble and exit signs.** "This only works if the network is there, so I'd test that first. And I'd look again when..."

| Red flag | Strong answer |
|---|---|
| Boxes in the first minute | Two or three questions, then numbers, then boxes |
| "My matrix says 83, so it's A." | "83 against 80 is a draw. This assumption decides, so I'd test it." |

**A follow-up question:** *"Your boss already loves one solution. What do you do?"*

A strong answer: "I'd put it on the table as one of the three. Then I'd ask the boss to set the weights, before we give any marks. If the favourite wins, we have real reasons. If it loses, the numbers say it, and not me. And if we still disagree, I'd suggest a small test of the riskiest point."

## Check your understanding

Eight questions. Four of them ask you to pick a shape, and to say why.

1. **All six clients said "must know". Why did they need different shapes?**

<details><summary>Answer</summary>

The words described a wish, not a force. The river has many independent listeners. For the mare, one place must decide before anybody is told. The choir leader only counts 45 answers.

</details>

2. **Why must one candidate be the boring one?**

<details><summary>Answer</summary>

It shows what you get with the least effort. The others must prove that they're worth their learning, cost and night calls.

</details>

3. **Two candidates have 83 and 80 points. What do you do?**

<details><summary>Answer</summary>

Treat it as a draw. Change the weights one by one, and see which force changes the winner. Then test the assumption behind that force.

</details>

4. **Which shape would you pick, and why? A theatre sells 300 numbered seats on its own page and at the door. Now and then, two people have the same seat.**

<details><summary>Answer</summary>

One small application with one database, and a key for show and seat that can exist only once. One place must decide, as with the mare. A ready ticket product is a strong second candidate.

</details>

5. **Which shape would you pick, and why? A sports club with 60 members wants its own app for the training times. They change twice a year.**

<details><summary>Answer</summary>

Build nothing. A message in the club's group does the job. Exit sign: the times change each week, or members must book a place.

</details>

6. **Which shape would you pick, and why? A software company sells to 500 dentists. One bad release in spring stopped all 500 for a morning.**

<details><summary>Answer</summary>

The loudest force is "a fault must not reach everybody". Try the boring candidate first: one system, releases in waves, and a quick way back. If that still leaves too much risk, use a few stamps, each with a part of the customers.

</details>

7. **Which shapes would you pick, and why? A bicycle rental has 90 stations. Locks must open quickly, also without internet. The owner wants a report each morning.**

<details><summary>Answer</summary>

Two shapes. The lock decides at the station, which is edge. One plain application holds customers, prices and trips, and a nightly query makes the report. The seam: trips arrive late, so each needs its own number and time.

</details>

8. **What makes a good exit sign?**

<details><summary>Answer</summary>

It has a number and an owner, and somebody can measure it. "If it gets slow" is a feeling. "More than 1 call in 20 ends with a slip for a month" is a sign.

</details>

## Key takeaways

- **Forces first, boxes later.** The deciding fact was always on paper by minute 12. The box was simply quicker.
- **A shape that was right this morning may be wrong for the next client.**
- **Three candidates, and one is boring.** Buying and building nothing are real answers.
- **Weights before marks, and a 1 on a heavy force is a veto.**
- **A small lead means "test it".** Write the pass line first.
- **Add a shape only when its force is louder than the cost of its seam.**
- **Finish the sentence.** Then write down what would change your mind.

## What next?

- **From here:** [The shape cards](#atl-cards) show each shape on one page. Then practise with new clients in [scenario bank 1](#atl-scenarios-1) and [scenario bank 2](#atl-scenarios-2).
- **Go deeper on this site:**
  - [Patterns that work together, and patterns that clash](#arch-decision-matrix/h-patterns-that-work-together-and-patterns-that-clash).
  - [Build, buy, rent or compose](#ea-build-buy), when a product is one of your candidates.
  - [Review boards that don't block](#ea-adr-rfc/h-architecture-review-boards-unblock-don-t-gatekeep), for larger companies.
- **Talk about it with your team:**
  - If we held our last six designs against a window, what would we see?
  - Which decision do we have without an exit sign?
- **Course map:** [The Architecture Atlas](#atl-story)

## Sources

- Richards and Ford, Fundamentals of Software Architecture, 2nd edition: https://nealford.com/books/SAF2e.html
- Microsoft, Architecture styles: https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/
- Dan McKinley, Choose Boring Technology (2015): https://mcfunley.com/choose-boring-technology
- James Shore, The Art of Agile Development, Spike Solutions: https://www.jamesshore.com/v2/books/aoad1/spike_solutions
- Michael Nygard, Documenting architecture decisions (2011): https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions
- Cybersource (Visa), Mass Transit guide (gates check a deny list before they open): https://developer.cybersource.com/docs/cybs/en-us/urban-mobility/developer/ctv/rest/mass-transit.html
- Fitness functions for architecture (InfoQ): https://www.infoq.com/articles/fitness-functions-architecture/
