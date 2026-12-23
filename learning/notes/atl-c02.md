---
title: Safed Laundry · Ch 2 · The drawing nobody could read
track: The Architecture Atlas
date: 2026-12-23
summary: The drawing is two metres wide, and everybody is proud of it. At two in the morning, a careful man follows it and restarts the wrong machine. How can a picture do that?
guess: C
decide: A
---

A long paper tube has just climbed the stairs of Naksha House, with a man behind it. This chapter is about drawings: how to make one that a tired person can read at night. You'll learn which drawing answers which question, and how to keep it true.

## Learning objectives

After reading this page, you'll be able to:

- Choose the right drawing for a question: context, container, sequence, deployment or data flow.
- Use the four zoom levels of the C4 model, and know which two are enough for most teams.
- Write names, arrows and a legend that a stranger understands.
- Keep drawings as text beside the code, and let a small check guard them.
- Review any architecture drawing in ten minutes with a short list of questions.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Safed Laundry washes clothes for 140 shops. Its whole system hangs on the wall in one drawing with 83 boxes.

At 02:07 the label printers stop. Pundalik follows the drawing and restarts the machine that it names. But the label program moved to another machine last November. Now the pick-up bookings are gone too.

The drawing wasn't only old. **It tried to answer every question at once, it belonged to nobody, and it lived far from the code.** So nobody could read it, and nobody noticed when it became false.

The fix is a set of five small drawings. Each has one question, one owner and a legend. They're written as text, in the same place as the code. A check fails when a part runs that isn't in the drawing, or runs on another machine. The next night alarm takes 7 minutes instead of 55.

This card sums up the shape. Again it's a way of working, not a way of building.

| Card | One drawing for one question |
|---|---|
| What it is | A few small drawings at fixed zoom levels, kept as text beside the code |
| Best for | Systems that more than one person must understand, change or repair |
| Avoid it when | The idea is two days old and will change tomorrow. Use a whiteboard |
| Time it takes | Half a day for the first two drawings, then minutes for each change |
| Who takes part | The people who build it, one person who's new, and one person who's on call |
| Hard part | Leaving things out |

> **Related tracks:** [Drawing for a security review](#sec-threat-modeling) · [Following a request with traces](#services-observability) · [ADRs live in the repo](#ea-adr-rfc/h-adrs-live-in-the-repo-next-to-the-code-they-govern) · [The first drawing in an interview](#sd-interview-framework)

## Words you need

These words help you talk about drawings without a quarrel.

| Word | Simple meaning |
|---|---|
| C4 model | Four zoom levels for software drawings: context, container, component, code |
| Context diagram | Your system as one box, with its users and neighbours |
| Container | In C4: something that runs or stores data, such as an app, a service or a database. It isn't only a Docker container |
| Component | A part inside one container, such as a module |
| Sequence diagram | Who calls whom, in which order, for one story |
| Deployment diagram | Which program runs on which machine |
| Data-flow diagram | Where one kind of data travels and rests |
| Trust boundary | A line where data passes from one zone of control into another |
| Legend, or key | A small box that explains shapes, colours and lines |
| Diagrams as code | Drawings written as text, so that you can review and compare them |
| arc42 | A free template with 12 sections for architecture documents |
| Runbook | Steps to follow when an alarm rings |
| On call | It's your turn to wake up when something breaks |

## 1 · The client at the door

We begin at the top of the stairs, where a paper tube is stuck.

**Monday, 28 September, 10:40. Naksha House, Bhopal.**

It takes three people to turn the tube. Then Pundalik Gaikwad steps out from behind it. He's the IT head of Safed Laundry: 140 shops, one big washing plant, and an app that sends somebody to pick up your shirts.

"I need a bigger table," he says again.

There isn't one. So they roll the drawing out on the floor. It's two metres wide. And out of the tube falls one red sock.

"Ah," says Pundalik. "That's for closing the tube. We found it in the plant in 2019. No tag, no partner. We wash 20,000 pieces a day, and nobody has ever asked for it."

Lopamudra Basu, the data architect, picks it up with two fingers. She puts name tags on everything. "A thing without an owner," she says quietly. She looks almost ill.

The whole team stands around the paper, with their shoes off.

"It's beautiful," says Nachiket Pathak, the junior architect. This Monday, he has fallen in love with a drawing tool with 400 icons.

"What's the purple line?" asks Maitreyi Joshi, who looks after quality and security.

Pundalik bends down. "That's... important," he says.

"And the dotted purple line?"

"Less important. I think. The colleague who drew it had a system."

"I see a forklift truck," says Tukaram Shinde, the operations lead. "Does it have an IP address?"

"The investors liked the forklift."

Dhananjay Rao counts and writes. Gargi Vishwakarma, the founder, hasn't said a word yet. She's sitting on the floor beside the word *TAG SRV*, with her pencil behind her ear.

"Who uses this drawing?" she asks.

"Everybody!" says Pundalik proudly. Then he thinks. "The auditor, last week. She asked where a customer's address is stored. We stood in front of it for twenty minutes."

"And?"

"We found the forklift."

These are Dhananjay's numbers.

| Fact | Value |
|---|---|
| Shops and washing plants | 140 shops, 1 plant |
| Pieces washed | About 20,000 a day, of which 5,400 at night for hotels |
| Night shift | 23:00 to 05:00, 15 pieces a minute |
| IT team | 7 people. Each is on call one week in seven |
| Boxes in the drawing | **83** |
| Arrows | 112, of which 23 have a word on them |
| Colours | 9 |
| Legend | None |
| File name | `architecture_v7_FINAL_really.pptx` |
| Last saved | 30 October last year |

The 83 boxes aren't all the same kind of thing. There are 12 programs, 9 machines and 26 small jobs. There are also 17 database tables, 11 outside companies and 8 other things. One of those is a person called "Ask the plant".

Pundalik wants "a better drawing". Maitreyi asks how they'd know that it's better. Together they write three scenarios.

| When... | The drawing must... | Measured by... |
|---|---|---|
| an alarm rings at night | lead the person on call to the right machine | under 2 minutes, 9 of 10 people |
| a new developer starts | explain the system without a guide | she draws it again after 30 minutes, with all main parts |
| the auditor asks about one kind of data | show each place where it's stored | one page, no phone call |
| a part is added or moved | change too | on the same day, or a check fails |

"I'm on call this week," says Pundalik, while they roll it up again. "Can we start on Friday?" He takes a photo of the drawing for his phone. The sock stays on the table.

**Your guess.** In three days, this drawing will send a careful man to the wrong machine. Why?

- **A.** He'll be tired, and he'll read a good drawing much too quickly.
- **B.** The drawing is too simple, and leaves out parts that he needs.
- **C.** The drawing answers all questions at once, and nobody must keep it true.

## 2 · The shape, drawn slowly

Think of the maps on your phone. You never see the whole country and one front door in the same picture. You zoom.

The **C4 model** by Simon Brown does the same for software. It has four levels, and each level is a separate drawing for a different reader.

| Level | What one box means | Who reads it | How often you need it |
|---|---|---|---|
| 1. Context | A whole system, or a kind of user | Everybody, also the auditor | Always |
| 2. Container | A program that runs, or a store of data | Developers and operations | Always |
| 3. Component | A module inside one program | Developers of that program | Only if it helps |
| 4. Code | A class or a table | Nearly nobody | Mostly never. Your editor can show it |

C4 itself recommends levels 1 and 2 for all teams. If you start with those two, you're already ahead of most walls.

This is level 1 for Safed Laundry. The whole system is one box.

```mermaid
flowchart TD
  cust["Customer<br/>books a pick-up"]
  staff["Shop and plant staff"]
  sys["Laundry system<br/>orders, pick-ups, labels, bills"]
  pay["Payment company<br/>outside"]
  sms["SMS company<br/>outside"]
  hotel["Hotel systems, 38<br/>outside"]
  cust -- "books and pays, by app" --> sys
  staff -- "scan pieces and print labels" --> sys
  sys -- "asks for money, HTTPS" --> pay
  sys -- "sends pick-up messages, HTTPS" --> sms
  hotel -- "send linen orders, one file a night" --> sys
```

*Legend: a box is a person or a whole system. "Outside" means another company runs it. An arrow points from the one that starts the talk.*

- There are six boxes. A new colleague can draw it from memory.
- Each arrow has a verb. "Books and pays" tells you something. A line alone doesn't.

But a map can't show everything. Some questions are about **time**, **place** or **data**. Each of these needs its own kind of drawing.

| Your question | The drawing | What it leaves out |
|---|---|---|
| Who uses it, and who are the neighbours? | Context | Everything inside |
| Which programs and databases are there? | Container | Machines, order in time |
| What happens first, and what next? | Sequence | All other stories |
| What runs on which machine? | Deployment | Why it exists |
| Where does this data go and rest? | Data flow | Control, timing |
| Which states can one thing have? | State | Who does the work |

The last column is the secret. A drawing gets its power from what it leaves out.

### One request, step by step

A sequence diagram tells one story from top to bottom. This one books a pick-up.

```mermaid
sequenceDiagram
  autonumber
  participant C as Customer app
  participant O as Order service
  participant P as Pick-up planner
  participant S as SMS company
  C->>O: Book a pick-up for Tuesday morning
  O->>P: Which slots are free near this address?
  P-->>O: 08:00 or 09:30
  O-->>C: Please choose
  C->>O: 09:30
  O->>P: Keep 09:30 for order 7731
  P-->>O: Kept
  O->>S: Send confirmation
  Note over O,S: If the SMS fails, the booking stays valid
```

- Read it once, and you know something that the big drawing never says. The planner *keeps* the slot.
- The note shows a fault path. Good sequence diagrams have at least one.

The auditor's question needs a data-flow diagram. Here's the journey of a customer's address.

```mermaid
flowchart LR
  app["Customer app"]
  ord["Order service"]
  db[("Order database<br/>address stored, 3 years")]
  plan["Pick-up planner<br/>address in memory"]
  drv["Driver's phone<br/>address until evening"]
  app -- "address, encrypted" --> ord
  ord --> db
  ord -- "address" --> plan
  plan -- "today's stops only" --> drv
```

- The address rests in one database and, for a day, on a driver's phone. That's the auditor's answer, on one page. Ask about backups and logs too, because they often hold copies.
- If you add lines for the trust boundaries, it's ready for [a threat modelling session](#sec-threat-modeling).

### Its rules

These five rules make a drawing readable.

1. **One drawing, one question.** Write the question at the top, as the title.
2. **One zoom level.** Never put a database table beside a company.
3. **Every box has a name, a kind and a job.** "Label worker, Python program, prints a label for each piece."
4. **Every arrow has a verb and one direction.** Add the technology if it helps: "sends label job, queue".
5. **It has a legend, an owner and a home beside the code.** Colours without a legend are decoration.

### Its family

These relatives also describe systems. They mix well.

- **UML**: a large family of standard diagrams. Sequence and state diagrams are part of it, and they're still very useful.
- **arc42**: a template for the whole document. It says *where* a drawing belongs, and leaves room for the reasons.
- **4+1 views**: an older idea with the same heart. Different readers need different views.
- **System landscape**: one zoom level above context. It shows all systems of a company.
- **Pictures made by tools**, from traces or from the cloud account: fresh, but they miss what they can't see, and the "why".

## 3 · The day it went wrong

It was his week on call, so it was his phone that rang.

### Why it looked right

Four years ago, the drawing had 12 boxes, and it was good. A colleague made it in one evening, for a meeting with investors.

Then each team added its part, because a complete picture seemed better than a half one. That was a friendly thought. The night jobs came in, then the tables, then the forklift.

It was printed for the wall, so that everybody could see it. And because it took a whole evening to change, one person did it for all. In spring, she moved to another company. She left a very kind goodbye cake.

### What happened

The plant washes hotel linen at night. Each piece gets a small label, so that it finds the way home.

| Time | What happened |
|---|---|
| Thu 1 October, 02:07 | Alarm on Pundalik's phone: `LBL-PRN no heartbeat`. The label printers stop |
| 02:13 | He opens the photo of the drawing. His phone shows about a tenth of it at a time |
| 02:24 | He finds *TAG SRV, prints labels*, on machine `tag-01`. He restarts `tag-01` |
| 02:26 | A second alarm. The app can't book pick-ups. The labels are still missing |
| 02:41 | He restarts `tag-01` again, because the drawing says so |
| 02:48 | He calls Tukaram |
| 02:55 | They stop using the drawing |
| 03:02 | Labels print again, after 55 minutes |
| 04:10 | 212 pick-up slots for the morning are back. `tag-01` kept them only in memory, so they're worked out again from the orders |
| 11:20 | Nine people finish sorting 825 pieces by hand |

Three hotels got their tablecloths late. One hotel served breakfast on pink ones, from a wedding. The guests took photos.

### The war room

Tukaram was awake, because the old radio on his desk had said something at last. It was only a hiss, but a friendly one.

```plaintext
#laundry-night                                          Thursday

pundalik.g    02:49  labels stopped. now bookings stopped too. I did the second one
tukaram.s     02:50  what did you restart?
pundalik.g    02:50  tag-01. it prints labels
tukaram.s     02:51  who says so?
pundalik.g    02:51  the drawing. box 41, between the purple and the forklift
tukaram.s     02:52  and what does tag-01 say?
pundalik.g    02:52  how do you mean?
tukaram.s     02:52  the machine. ask it what it's running
plant-night   02:53  hello, 690 pieces here without a name. more are coming
nachiket.p    02:53  I'm awake too. could we draw it new, quickly?
tukaram.s     02:53  no
lopamudra.b   02:54  towels without a name. I'm putting my shoes on
pundalik.g    02:54  I followed it exactly. twice
gargi.v       02:54  then the drawing is wrong, not you
```

### You decide

It's 02:54. The plant washes 15 pieces a minute. What do you tell Pundalik?

- **A.** Put the drawing away. Ask the running machines which one prints labels, and restart only that one.
- **B.** Restart every machine near the word "labels" on the drawing, one after the other.
- **C.** Wait for the morning. A colleague who helped with the drawing starts work at nine.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is the best choice. A machine always knows what it's running today. One command lists the running programs, and `label-worker` appears on `plant-edge-02`. The restart takes two minutes. They write down each step, so that the next person has it.

**B.** There are five machines near that word. One of them takes payments. You might hit the right one, but you've already seen what a wrong restart costs. At night, fewer actions are better than more.

**C.** It's calm, and that has value. But 366 more minutes at 15 pieces a minute isn't calm for the plant. The shift ends at 05:00, with about 1,900 more pieces without a label. And the colleague knows the drawing. He may not know the change.

</details>

## 4 · Finding the cause

On Friday, the meeting happens as planned. The sock is still on the table. Nobody has tidied it away, because nobody feels responsible for it.

### Step 1 · Compare the paper with the machines

Tukaram asks each machine what it's running. This is the part that matters.

```plaintext
$ ./what-runs-where.sh
MACHINE         PROGRAM            SINCE
tag-01          pickup-planner     18 Nov
plant-edge-02   label-worker       18 Nov
app-01          job-queue          02 Sep
app-01          order-service      21 Sep
...
```

- On 18 November, the label program moved into the plant, closer to the printers. That was a good idea.
- The old machine was still strong, so it got a new job. It kept its old name.

Then the team checks all 83 boxes. 58 are still right. 14 no longer exist. 11 have a new name or a new job. And 9 things are running that the drawing has never heard of.

So 25 of 83 boxes, or 30%, are false. You can't see which ones.

### Step 2 · Look at two histories

Nachiket puts the history of the code beside the history of the drawing. The time is the same: eleven months.

| Since 30 October | Code | Drawing |
|---|---|---|
| Changes that went live | 126 | 0 |
| Changes that moved, added or removed a part | 26 | 0 |
| People who changed it | 7 | 0 |
| Place | Git, reviewed by a colleague | A shared folder, in a folder called *old_new* |

So 26 times, somebody knew that the drawing had become false. But it was in another program and another folder, and it was somebody else's.

### Step 3 · Give twelve people one question

Maitreyi wants a number. She asks 12 people from the company: "On which machine are labels printed? Show me on the drawing."

They give five different answers. Two people are right, and one of those has guessed. The middle time is 6 minutes and 10 seconds: half were quicker, half were slower. And that's in daylight, with coffee.

"It's a very good test of patience," says Dhananjay.

### Step 4 · Collect the real questions

Gargi asks everybody to write down why they last looked at the drawing. She sorts the answers on the floor.

| Question | Who asked | What the big drawing gave |
|---|---|---|
| Which machine must I restart? | On call | 83 boxes, 25 of them false |
| Where's the customer's address? | Auditor | The forklift |
| What happens after "book"? | New developer | 112 arrows, no order |
| Which companies do we depend on? | Finance | 11 names, spread over two metres |
| What does our system do? | Investors | A nice feeling |

"Five questions, five readers," says Gargi. "Which one was it drawn for?"

"The investors," says Pundalik. "Four years ago."

### Red herring: "The drawing was simply out of date"

This looks like the full answer, and everybody nods. The cure would be easy, too: correct it, and check it on the first Monday of each month.

So they try it. Two people correct the whole drawing. It takes two days. Then Maitreyi repeats her test with 12 other people and the *correct* drawing.

It's better, but it isn't good. The middle time is 3 minutes and 50 seconds, and 3 of 12 still point to the wrong box. After nine working days, two more changes go live, and the drawing is false again.

**Only half true.** Its age caused that night. But a fresh drawing of this kind is still hard to read, and it starts to get old on the day you print it.

### The root cause

**One picture tried to answer every question, belonged to nobody, and lived far from the code.**

These three faults helped each other:

1. **Too many questions.** Machines, tables, companies and a forklift stood side by side. So the reader had to work out what each box *is* before asking what it does.
2. **No owner.** After spring, changing it was nobody's job. 26 times, a kind person thought, "Somebody will update it."
3. **Far from the code.** A change of the system and a change of the drawing happened in different places. So nothing could remind you.

There was a fourth, small one. The alarm said `LBL-PRN`, the drawing said `TAG SRV`, and the program was called `label-worker`. That's three names for one thing, at two in the morning.

Pundalik had done everything right. He trusted the only map he had.

## 5 · The better shape

Phase A makes the next night safe. Phase B replaces the big picture with five small ones.

### Phase A · Stop the pain

These four things are done by Friday evening.

| Action | Side effect |
|---|---|
| A strip of red paper over the wall drawing: *Not for use at night* | For three days nobody has any picture. New people ask a lot |
| A list "what runs where", made by the machines themselves each hour | It shows names, but not reasons. Somebody restarts a program that was stopped on purpose |
| Alarms carry the real name: `label-worker on plant-edge-02 is silent` | Old searches and one report no longer find their alarms |
| `tag-01` gets a new name: `planner-01` | Two scripts still use the old name, and fail on Saturday |

### Phase B · Change the shape

This takes two weeks, beside the normal work.

**1. One drawing for each real question.**

The team takes the five questions from the floor. Each becomes a small drawing, or a list, with a title, an owner and a home.

| Title | Kind | Owner | Changes |
|---|---|---|---|
| What is our system, and who's around it? | Context | Pundalik | Once or twice a year |
| Which programs and databases do we run? | Container | The lead developer | With the code |
| What runs where? | Deployment | The developer who looks after the machines | With each move |
| How does a pick-up get booked? | Sequence | The developer of the planner | With the code |
| Where does personal data go? | Data flow | The developer of the order service | Reviewed twice a year |

Each owner is one person. "The whole team" is a polite word for nobody.

**2. Write the drawings as text.**

**Diagrams as code** means that you write the parts and the lines as text, and a tool draws the picture. Then a drawing can be reviewed, compared and merged like code. This is a part of the file. It uses the Structurizr language. Its strong side: you describe each part once, and get several drawings from it.

```plaintext
// docs/architecture/workspace.dsl
workspace "Safed Laundry" {
  !identifiers hierarchical
  model {
    plantStaff = person "Plant staff" "Scan and sort pieces"
    laundry = softwareSystem "Laundry system" {
      orders  = container "order-service"  "Owns orders and prices" ".NET"
      planner = container "pickup-planner" "Keeps pick-up slots" "Python"
      queue   = container "job-queue"      "Holds label jobs" "RabbitMQ"
      label   = container "label-worker"   "Prints one label for each piece" "Python"
    }
    laundry.orders -> laundry.queue "Puts label jobs into"
    laundry.label -> laundry.queue "Takes label jobs from"
    laundry.label -> plantStaff "Prints labels for"
    live = deploymentEnvironment "Live" {
      deploymentNode "planner-01" "Machine in the office" {
        containerInstance laundry.planner
      }
      deploymentNode "plant-edge-02" "Small computer in the plant" {
        containerInstance laundry.label
      }
    }
  }
  views {
    container laundry "Programs" {
      include *
      autolayout lr
    }
    deployment laundry live "WhatRunsWhere" {
      include *
      autolayout lr
    }
  }
}
```

- `label-worker` is described once. If its name changes, both drawings change.
- The names are the real names of the programs. No nicknames.
- For a single small drawing, Mermaid inside a Markdown file is simpler. Many Git websites show it directly.

**3. Give the arrows verbs.**

The old drawing had 89 arrows without a word. The team rewrites them, or deletes them. This table shows the difference.

| Before | After |
|---|---|
| A line | order-service **puts label jobs into** job-queue |
| "uses" | pickup-planner **reads addresses from** order-service, HTTPS |
| "data" | order-service **sends name and amount to** the payment company, HTTPS |
| Purple, dotted | Deleted. Nobody could say what it meant |

**4. One page for the night.**

The person on call doesn't want a map. She wants a door number. So there's one table, and each alarm links to its row.

| Alarm says | Where | Restart does | Before you restart |
|---|---|---|---|
| label-worker silent | plant-edge-02 | Labels stop for 1 minute | Look at the queue. Jobs wait safely there |
| pickup-planner silent | planner-01 | **Slots in memory are lost** | Run `save-slots` first |
| order-service slow | app-01 | Bookings stop for 1 minute | Check the database first |

The third column would've saved Pundalik's night. It tells you what *else* you'll break.

Two things belong to this page. Keep a copy that opens when the network is down, such as a PDF on the phone. And repair the worst row: from November, the planner saves its slots in a database, so a restart loses nothing.

**5. Keep reasons and drawings together.**

The team uses **arc42**, a free template with 12 sections. They don't fill all of them. They start with six: goals, context, building blocks, deployment, decisions and risks. Empty sections are deleted, not filled with nice words.

Decisions go into **ADRs**, the one-page records from [chapter 1](#atl-c01). The move of the label program finally gets one. Nobody had written down that it happened because of the slow line to the plant.

**6. A change isn't finished without its drawing.**

There's one new line in the review template: *Did a part appear, move or disappear? Then the drawing changes in this same request.* And because people forget, a small check compares the drawing with the machines. You'll find it [in the project section](#h-use-it-in-your-own-project).

> **Wait, why this?** Nachiket asks: *"The machines know the truth. Why don't we let a tool make all drawings from the running system? Then they're never wrong."*
>
> **Reasons and costs** (Gargi, still on the floor):
> - **A tool shows what is, not what matters.** It gives you 78 things in one picture. We've just taken that off the wall.
> - **It can't know the reason.** "Moved because the line is slow" isn't in any machine.
> - **It can't show a plan.** You also need drawings of things that don't exist yet.
> - *When the other option is better:* for "what runs where", let the machines make the list. And with hundreds of services, a service map from traces is often the only one that stays fresh.

### The design after

This is the main part of the container diagram, level 2. Its title is a question: *Which programs and databases do we run?*

```mermaid
flowchart TD
  capp["Customer app<br/>phone, books pick-ups"]
  sapp["Shop app<br/>tablet, scans pieces"]
  ord["order-service<br/>.NET, owns orders and prices"]
  plan["pickup-planner<br/>Python, keeps slots"]
  q[["job-queue<br/>holds label jobs"]]
  lab["label-worker<br/>Python, prints labels"]
  db[("order-db<br/>orders and addresses")]
  capp -- "books, HTTPS" --> ord
  sapp -- "adds pieces, HTTPS" --> ord
  ord -- "asks for free slots, HTTPS" --> plan
  ord -- "reads and writes, SQL" --> db
  ord -- "puts label jobs" --> q
  lab -- "takes label jobs" --> q
```

*Legend: a box is a program we run. A shape like a tin is a database. A box with double sides is a queue. Owner: the lead developer. Last changed together with release 412.*

And this is the same part of the deployment diagram: *What runs where?*

```mermaid
flowchart LR
  subgraph office["Office, machine room"]
    a1["app-01<br/>order-service, job-queue"]
    p1["planner-01<br/>pickup-planner"]
    d1[("db-01<br/>order-db")]
  end
  subgraph plant["Washing plant"]
    e2["plant-edge-02<br/>label-worker"]
    pr["4 label printers"]
  end
  a1 --> d1
  a1 --> p1
  e2 -- "label jobs, over the slow line" --> a1
  e2 --> pr
```

- It has five boxes. On a phone at two in the morning, all of it fits on the screen.
- The words "over the slow line" keep the reason alive.

### Did it work?

In the third week, Maitreyi repeats her test with 12 new people. On 19 November at 02:31, the printers give them a real one.

| Measure | Big drawing | Five small ones |
|---|---|---|
| Find the machine that prints labels, middle time | 6 min 10 s | **35 s** |
| Right answers | 2 of 12 | 12 of 12 |
| Label alarm, from ring to repair | 55 min | **7 min** |
| Pieces without a label | 825 | 105, and the queue printed them later |
| Auditor's question about addresses | 20 min, no answer | 1 page |
| New developer draws the main parts from memory | Not tried | After 25 minutes, 6 of 7 parts |

**What got worse.** There are now five drawings and one night page to keep true, not one poster. In the first month, the check stopped 14 change requests, and people weren't always polite about it. Two of the 14 were false alarms.

And the wall is empty. Pundalik misses the big picture, because visitors loved it. So the old drawing hangs in the kitchen now, under the title *Art*.

## 6 · Same shape, five other places

The question decides the drawing, in every industry.

### Scenario 1 · Bank: the auditor and the account number

A small bank has 60 systems. Once a year, an auditor asks: "Show me each place where a full account number is stored." Last year, four people needed three weeks to answer.

A context diagram is too far away for this, and a container diagram is too full. The right one is a **data-flow diagram** for one kind of data. Each store gets three facts: who owns it, how long the data stays, and whether it's encrypted.

What you change: draw the trust boundaries, which are the lines where data passes into another zone of control. An arrow that crosses such a line needs a reason and protection, such as encryption. Start from the data and not from the systems, or you'll draw all 60 again.

What to watch: copies that nobody calls a system. In this bank, the seventh store was a spreadsheet, sent by email each Monday. Ask people what they download. Then make the drawing part of each new project's checklist, so that next year's answer takes an hour.

### Scenario 2 · Open source: three hundred strangers

A free library for image editing has 4 maintainers, and about 300 people who have sent a change. The code is 90,000 lines. New people ask the same question each week: "Where do I start?"

Here, level 3 is worth it. A **component diagram** of the core shows eight modules, and one line under each says what may use what. In a company, a colleague can explain that at lunch. Strangers can't come to lunch.

What you change: the reader is a guest with ten free minutes. So put one drawing in the first file of the project, written in Mermaid. Then anybody can correct it with the same tools as the code.

What to watch: a drawing that shows a wish. If the drawing says "plug-ins never touch the core" and the code does it 40 times, newcomers will trust neither. Let an import check guard the walls, as [chapter 4](#atl-c04) does. Mark planned parts clearly as planned.

### Scenario 3 · Start-up: five people and a new idea every Tuesday

Five founders build an app that finds a free parking place. They've changed the idea three times in two months. One of them has read about C4. She plans all four levels, 12 sections of arc42, and a weekly documentation hour.

**Here the shape looks right, and it's wrong.** All five sit at one table, and half of the boxes will be gone in ten days. The drawings would be true for less time than it takes to make them. Writing them would even hurt, because people keep an idea longer after they've drawn it nicely.

The better choice is a whiteboard, a photo and a date. Add one page of text: what we're building, for whom, and the two decisions that would be hard to undo.

There's a sign that it's time for more. When the sixth person joins, or when somebody is on call alone, make levels 1 and 2. That's half a day. The idea will have calmed down by then, too.

### Scenario 4 · Hospital: a robot that fetches medicine boxes

A robot in a hospital pharmacy takes boxes from a shelf and puts them on a belt. Five programs work together: order, stock, robot control, belt and safety stop.

Each program is easy to understand. The difficulty is **time**. What if the stop button is pressed while the arm holds a box? What if the stock is updated, but the box falls back?

So the most important drawing is a sequence diagram for each fault, plus a state diagram of the arm: *free, moving, holding, stopped*. The team draws nine fault stories. In the third one, they find that "stopped" has no way back to "free" without a person. Now that's a decision, and it isn't a surprise any more.

What you change: write times on the arrows, such as "within 200 ms". What to watch: these drawings are safety documents. They need a version, a second reader, and a test for each state change. A friendly sketch isn't enough here.

### Scenario 5 · Science: eleven steps from a star to a chart

A telescope team turns 2 terabytes a night into clean pictures. The data passes through 11 steps. A student asks: "This star looks too bright. Which step did that?"

A container diagram would show 11 boxes and answer nothing. The team needs a **data-flow diagram with versions**: which file came from which file, by which step, with which settings. This is often called lineage, the family tree of data.

What you change: a person draws the 11 steps once, with a reason for each. The family tree of a single picture is made by the machine, because there are 40,000 new pictures a night.

What to watch: settings that nobody writes down. In this team, one correction table was changed by hand each month. It wasn't in the drawing, because "it isn't a program". It was the reason why the star was too bright. If it can change the result, it belongs in the picture.

## 7 · A new page in the Atlas

It's Monday, 14 December. Pundalik comes up the stairs without a tube. His whole architecture is in his pocket, on his phone.

"Seven minutes," he says. "On 19 November, at half past two. I read one line, I restarted one machine, and I went back to sleep. My wife thought it was a wrong number."

Gargi opens the Atlas at page two. "How much should we write here?"

"How much detail does a drawing need?" asks Pundalik at the same time.

"That depends," says Gargi.

Nobody moves. The radio hisses softly. Then Nachiket picks up the jar with both hands, like a waiter with a very good cake, and carries it to the founder.

*Clink.*

"On the question of the reader," Gargi says, and she's laughing now. "If she wants to restart a machine, a name and a place. If she wants to understand the system, six boxes and the verbs. If you don't know the reader, don't draw yet."

"That would've been free," says Nachiket happily.

They write the page together:

> *A drawing answers one question for one reader. Write the question on top. Let it live beside the code, with an owner. What you leave out makes it useful.*
>
> *Costs: half a day to start, and some discipline with each change.*

"One more thing," says Pundalik. He looks for the sock.

It isn't on the table. In October, Lopamudra had given it a name tag: *Found in 2019. Whose am I?* She'd hung it in the window of the oldest shop. It took four days. A man of 81 came in with the other one in his coat pocket. He'd kept it for seven years, just in case.

"We had it all that time," says Pundalik. "We even closed the tube with it. Nobody ever put it where the right person could see it."

Lopamudra says nothing. She writes on the tag, *Owner found*, and puts it into the Atlas, between pages one and two.

Pundalik turns to the next page. It's already full.

"That one is from the summer," says Gargi. "A client changed one rule. In three places."

"And how many places were there?"

Gargi takes the pencil from behind her ear. "That," she says, "is what 1,260 students wanted to know."

**→ Next: [Chapter 3 · One rule in four places](#atl-c03)**

## When to choose it, and when not

This table helps you choose how much to draw.

| Sign | Points to small drawings as code | Points to something else |
|---|---|---|
| More than one team, or somebody is on call | Context, container and "what runs where" | |
| People ask the same question again and again | One drawing for exactly this question | |
| An auditor or a customer needs proof | Data flow, with owner and date | |
| The idea changes each week | | A whiteboard photo with a date |
| Hundreds of services | Context by hand | A service map, made from traces |
| The question is "why did we do that?" | | An ADR. Text beats boxes here |
| The question is "how does this function work?" | | The code, a test, and a good name |

**The first signs that you've outgrown your drawings:**

- People stop pointing at the drawing, and start with "forget the picture, really it's like this".
- One drawing needs more than 15 boxes, or a third colour.
- You have more than about ten systems. Then add a landscape drawing above the context level.

## Use it in your own project

You can do the first four steps on Monday, with the drawing you already have.

1. Print your main drawing. Ask three people: "What does this arrow mean?" Write down the answers.
2. Compare the boxes with what's really running. Count the right ones, the gone ones and the missing ones.
3. Collect the last five questions that people brought to the drawing.
4. Draw the context diagram again, with at most eight boxes and a verb on each arrow.
5. Move it into the repository, beside the code. Write an owner under it.
6. Add the question "Did a part appear, move or disappear?" to your review template.

Use this list when you review a drawing. Most of it follows the public C4 checklist.

- Does it have a title that says the kind and the scope?
- Is there a legend for each colour, shape and line?
- Does each box have a name, a kind and a job? Are all boxes at one zoom level?
- Does each arrow have a verb, and does the verb fit its direction?
- Can a stranger explain the short forms?
- Who owns it, and when was it last true?

Here's the ADR for the drawings, ready to copy.

```markdown
# ADR-0007: Drawings are text and live beside the code

Status: accepted, 23 October 2026. Owner: Pundalik Gaikwad, Safed Laundry

## Context
Our single drawing had 83 boxes. 25 of them were false after eleven months.
On 1 October it sent the person on call to the wrong machine.
26 changes had moved a part, and none of them touched the drawing.

## Decision
We keep five small drawings as text in docs/architecture.
A change that adds, moves or removes a part changes the drawing in the same request.
A check compares names and machines with what's running, in the pipeline and each night.

## Consequences
+ Drawings are reviewed like code, and their history is visible.
+ The person on call has one page with real names.
- We have less freedom in the layout. The tool places the boxes.
- Some change requests will be stopped by the check.

## When we look again
If the check gives more than 2 false alarms a month, or if we pass 30 programs.
```

This check guards the drawing. It compares two lists: which program runs where in the text, and which program really runs where. Names alone aren't enough. Last November, the label program kept its name, and only its machine changed.

```python
import re

def drawn(dsl: str) -> set[tuple[str, str]]:
    names = dict(re.findall(r'(\w+)\s*=\s*container\s+"([^"]+)"', dsl))
    pairs, machine = set(), ""
    for kind, word in re.findall(r'(deploymentNode|containerInstance)\s+"?([\w.-]+)', dsl):
        if kind == "deploymentNode":
            machine = word
        else:                                    # laundry.label -> label-worker
            pairs.add((names[word.split(".")[-1]], machine))
    return pairs

def compare(dsl: str, running: set[tuple[str, str]]) -> list[str]:
    boxes = drawn(dsl)
    return ([f"running, but not drawn: {p} on {m}" for p, m in sorted(running - boxes)]
          + [f"drawn, but not running: {p} on {m}" for p, m in sorted(boxes - running)])

dsl = '''
  planner = container "pickup-planner" "Keeps slots"
  label   = container "label-worker"   "Prints labels"
  deploymentNode "planner-01" { containerInstance laundry.planner }
  deploymentNode "tag-01"     { containerInstance laundry.label }
'''
running = {("pickup-planner", "planner-01"), ("label-worker", "plant-edge-02")}

for line in compare(dsl, running):
    print(line)
# running, but not drawn: label-worker on plant-edge-02
# drawn, but not running: label-worker on tag-01
```

The example text is shortened to fit here. Run the check in the pipeline and once each night, and let it fail if the list isn't empty. Keep a short list of allowed exceptions, each with a date.

These tools can help. Features change, so check the current docs.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Drawings as text | Mermaid in Azure DevOps wikis | Structurizr, PlantUML, Mermaid | Boxes made of letters in a text file |
| What's really running | Azure Resource Graph, Application Insights map | OpenTelemetry with a trace viewer | A script and a table |
| The document around it | Azure DevOps wiki | arc42, MkDocs | One Markdown file |
| A quick first idea | Whiteboard app | Excalidraw | Paper, a photo, a date |

## In plain English

Your cousin is coming to a wedding in your town, and he asks for the way to your house.

Your uncle is a generous man. He sends one big drawing with everything on it: the bus lines, the water pipes, the names of all neighbours, the good sweet shop. He has also marked where he once saw a snake. The bus stop in the drawing moved last winter.

Your cousin stands in the dark with two suitcases. He turns the paper round and round. In the end he follows a water pipe.

Then your little sister sends him three lines: *Get out at the blue temple. Walk with the river on your left. Red door.* He's there in six minutes.

She knows less than your uncle. But she asked, "Where are you standing now, and what do you need?"

**Where this example does not fit:** a house stays where it is, so three good lines last for years. Software moves each week. Even your sister's message would be wrong by Friday, if nobody had the job of checking it.

## How to use this in an interview

In a system design round, your drawing is half of your answer. The question may also come directly: **"How do you document an architecture?"**

**Things to say:**

1. "I start with the reader and the question. Then I choose the kind of drawing."
2. "I draw context and containers first. I go deeper only where the risk is."
3. "Every arrow gets a verb and a direction. I say what's sent, and who starts."
4. "The drawings are text beside the code, and a check compares them with the running system."
5. "Reasons go into decision records. A picture can't say why."

| Red flag | Strong answer |
|---|---|
| Fifteen boxes in the first two minutes | One box for the system, the users, the neighbours. Then you zoom in |
| "This line means they're connected." | "The order service sends a label job through a queue, so a slow printer can't block an order." |
| "We keep a full diagram in the wiki." | "Who changes it when a part moves? Ours fails the build." |
| "The code is the documentation." | "The code shows how. It can't show what we decided *not* to do, or what runs where." |

**A follow-up question:** *"You join a company with 150 services and no drawings. What do you do in the first month?"*

A strong answer: "I wouldn't draw 150 boxes. I'd get a service map from traces, so I know what's true. Then I'd choose the three journeys that earn money, and draw each as a sequence with the people who know it. I'd make one landscape drawing with 10 to 15 business areas, not services. Each area gets an owner. The rest is drawn when somebody has a real question."

## Check your understanding

Eight questions. Three of them ask which drawing, or which way of working, you'd pick.

1. **What are the four levels of C4, and which two do most teams need?**

<details><summary>Answer</summary>

Context, container, component and code. Most teams need context and container. Use component only when it adds something, and leave the code level to your editor.

</details>

2. **What does "container" mean in C4?**

<details><summary>Answer</summary>

Something that runs or stores data: a web app, a service, a phone app, a database, a queue. It may run in a Docker container, but the word doesn't mean that here.

</details>

3. **Which drawing would you pick, and why? A shopper sometimes pays twice when the network is slow.**

<details><summary>Answer</summary>

A sequence diagram. The fault is about order and time: which call is repeated, and who notices? Draw the normal story first, and then the story in which one answer comes too late.

</details>

4. **Which drawing would you pick, and why? A new law says that health data may not leave the country.**

<details><summary>Answer</summary>

A data-flow diagram for that kind of data, joined with a deployment diagram that shows the places. You need to see each store, each outside company and each line that crosses the border.

</details>

5. **The team corrected the big drawing. Why wasn't the problem solved?**

<details><summary>Answer</summary>

It was still hard to read: 3 minutes and 50 seconds, and 3 of 12 people were wrong. It mixed zoom levels and questions. And after nine working days it was false again, because nothing connected it with the code.

</details>

6. **Which way of working would you pick, and why? Two students build a game for a competition that ends in three weeks.**

<details><summary>Answer</summary>

A whiteboard photo with a date, and nothing more. Both know everything, and nobody is on call. If the game wins and gets a team, draw context and containers then.

</details>

7. **Why did the alarm name matter so much?**

<details><summary>Answer</summary>

One thing had three names: `LBL-PRN`, `TAG SRV` and `label-worker`. The person on call had to translate in the night. One name in the alarm, the drawing and the program removes that step.

</details>

8. **What can a drawing made by a tool never tell you?**

<details><summary>Answer</summary>

The reason, the plan, and what matters most. It shows what's there today. Why the label program moved into the plant must be written by a person.

</details>

## Key takeaways

- **One drawing, one question, one reader.** Write the question on top.
- **Zoom like a map.** Context and container are enough for most teams.
- **Give every arrow a verb,** every colour a legend, and every drawing an owner.
- **Keep it beside the code.** A drawing in another place gets old without a sound.
- **Let a check compare names and machines.** People forget kindly. A check doesn't.
- **For the night, make a table, not a map:** alarm, machine, and what else a restart will break.
- **A false map is worse than no map,** because careful people will follow it.

## What next?

- **Next chapter:** [One rule in four places](#atl-c03). We open one box and look at the inside: where does a business rule live?
- **Go deeper on this site:**
  - [Threat modelling](#sec-threat-modeling), which starts from a data-flow diagram.
  - [Observability](#services-observability), for maps that the running system draws itself.
  - [ADRs and RFCs](#ea-adr-rfc), for the reasons behind the boxes.
  - [The interview framework](#sd-interview-framework), for drawing under time pressure.
- **Talk about it with your team:**
  - Which box on our wall is no longer true, and who knows it?
  - If one of us is on call tonight, which page does she open first?
- **Course map:** [The Architecture Atlas](#atl-story)

## Sources

- The C4 model by Simon Brown: https://c4model.com/
- C4, software architecture diagram review checklist: https://c4model.com/diagrams/checklist
- C4, system landscape diagram: https://c4model.com/diagrams/system-landscape
- arc42, the free template for architecture documents: https://arc42.org/
- Structurizr, tutorial of the text language: https://docs.structurizr.com/dsl/tutorial
- Structurizr, language reference: https://docs.structurizr.com/dsl/language
- Mermaid, diagrams from text: https://mermaid.js.org/
- Michael Nygard, Documenting architecture decisions: https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions
