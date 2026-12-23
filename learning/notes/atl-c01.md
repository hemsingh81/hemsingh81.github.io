---
title: Pustak Setu · Ch 1 · The jar of it depends
track: The Architecture Atlas
date: 2026-12-23
summary: A library site was built for a million people, and 900 use it. It's fast, safe and never down. So why does it take three weeks to say that Friday is a holiday?
guess: B
decide: C
---

Welcome to Naksha House, a small architecture practice above a bicycle repair shop in Bhopal. In each chapter a client climbs the stairs with a problem, and the team finds a shape that fits. This first chapter comes before all shapes: it shows how to find out what the client really needs, and how to choose.

## Learning objectives

After reading this page, you'll be able to:

- Explain what software architecture is, in words that a client understands.
- Turn a wish such as "fast" into a quality scenario with six parts and a number.
- Rank wishes with a utility tree, and say what you'll *not* build.
- Find the trade-offs of a design in one afternoon, with a light review.
- Record a decision so that a new colleague understands it two years later.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Pustak Setu runs one booking site for 62 city libraries. They had asked for a "fast, secure and scalable" system, and they got one. It can serve a million people a day. About 900 come.

But a holiday can't be changed in less than 21 days. So 412 people stand in front of locked doors.

Nobody did bad work. **The wishes had no numbers, and nobody had ranked them.** The supplier had to guess what mattered, and "easy to change" wasn't even on the list.

The team writes each wish as a **quality scenario**, which is a small story with a measure. They rank the scenarios, compare three designs, and write the choice down. Opening hours become simple data that a librarian can edit. The next holiday takes 9 minutes.

This card sums up the shape. Here it's a way of working, not a way of building.

| Card | From wishes to a decision |
|---|---|
| What it is | Write wishes as scenarios with numbers, rank them, compare a few designs, record the choice |
| Best for | A new system, a big change, or a choice between suppliers |
| Avoid it when | The choice is small and easy to undo. Then try it and look |
| Time it takes | Half a day for a small system, two or three days for a big one |
| Who takes part | The person who pays, two or three users, developers, operations, and one person who asks the questions |
| Hard part | Making people say which wish comes second |

> **Related tracks:** [What the nines really mean](#sd-numbers/h-availability-what-the-nines-really-mean) · [Service levels and error budgets](#sre-slos) · [ADRs and RFCs in depth](#ea-adr-rfc) · [Templates to copy](#ea-templates)

## Words you need

These words come back in every chapter of the Atlas.

| Word | Simple meaning |
|---|---|
| Software architecture | The big parts of a system, how they connect, and the decisions that are hard to change later |
| Architecture style, or shape | A well-known way to arrange the parts, with known strengths and costs |
| Quality attribute | How well a system does its work: speed, safety, ease of change and so on |
| Quality scenario | One wish as a small story in six parts, with a measure |
| Response measure | The number that says "good enough" |
| Utility tree | A list of qualities, split into scenarios, each with a rank |
| Trade-off | You get more of one quality and pay with another |
| ATAM | Architecture Trade-off Analysis Method, a way to review a design against scenarios |
| Availability | The share of time in which the system works |
| One-way door | A decision that's very hard to take back |
| Two-way door | A decision you can undo cheaply |
| ADR | Architecture decision record: one or two pages about one decision and its reasons |
| Lead time | The time from "please change this" until users see it |

## 1 · The client at the door

We begin on a staircase that smells of rubber and chain oil.

**Monday, 16 March, 10:15. Naksha House, Bhopal.**

"Naksha" means a map, or the plan of a building. The office has one long table and six chairs. Only five of the chairs are safe.

On the wall hangs **the Atlas**, a paper book as tall as a child. After each client, the team adds one page: the shape, who it fits, and what it costs. Today it's new, and every page is empty. Beside it stands a large glass jar with a paper label: *IT DEPENDS. ₹1.*

A woman comes in with a cloth bag full of folders. Yashoda Nair is the chief librarian of Pustak Setu, 62 city libraries with one website. She has come on a Monday because on Mondays the libraries are closed.

"We need a new system," she says. "It must be fast, secure and scalable."

Six people look at her in six different ways.

- **Gargi Vishwakarma**, the founder, takes a flat carpenter's pencil from behind her ear. "What happened last week that made you climb our stairs?"
- **Nachiket Pathak**, the junior architect, has already drawn nine boxes. Each Monday he falls in love with a new architecture. "Scalable! Then it's microservices!"
- **Dhananjay Rao**, who looks after speed and cost, writes a price on each of the nine boxes.
- **Tukaram Shinde**, who runs deliveries and operations, looks up from an old radio. "Who wakes up when this box breaks? And this one?"
- **Lopamudra Basu**, the data architect, opens a packet of name tags. "Who owns the list of holidays?"
- **Maitreyi Joshi**, who looks after quality and security, asks the shortest question. "Fast. How will we know?"

Yashoda looks from one to the other. "The last supplier only asked where to send the bill."

"How big should it be?" she asks then.

"Well," says Nachiket, "it depends."

The room goes quiet. Tukaram pushes the jar across the table. *Clink.*

"That's our only house rule," Gargi explains. "You may say 'it depends'. But if you stop there, it costs one rupee. Finish the sentence and it's free."

"It depends on how many people come at the same time," says Nachiket quickly. "If it's thousands, we need many servers. If it's a few, one is enough."

"Good. That would've been free."

Yashoda laughs for the first time. Then she takes something out of the bag: a clock made of cardboard, with two paper hands and the words *We open again at...*

"Each library has one of these on the door," she says. "It's from 1987. When our hours change, somebody turns the hands. That takes five seconds. On the website, the same change takes three weeks."

"Three weeks," repeats Tukaram slowly.

"The city has moved this week's holiday from Thursday to Friday. They told us on 4 March. I asked for the change on the same day." She looks at the calendar on the wall. "It'll be ready on the 25th."

These are the numbers from her folders.

| Fact | Value |
|---|---|
| Libraries on one site | 62 |
| Open | Tuesday to Sunday, 10:00 to 20:00 = 60 hours a week |
| People who use the site | About **900 a day** |
| Size in the last contract | **1,000,000 people a day** |
| Parts to run | 14 services, 5 databases, 2 data centres |
| Promised uptime | 99.99% |
| Time to change the hours of one day | **21 days** |
| Running cost | ₹4,60,000 a month, illustrative |
| The library's own developers | 2 |

Maitreyi has listened for ten minutes. Now she turns four wishes into first drafts. The last column is a guess until Yashoda agrees.

| When... | The system must... | Measured by... |
|---|---|---|
| the city moves a holiday | show the new hours everywhere, without a developer | 15 minutes after a librarian saves it |
| it's a Saturday in exam month, with five times the usual visitors | answer a book search | under 2 seconds for 95 of 100 searches |
| a logged-in person asks for somebody else's loans | refuse, and write it down | 100 of 100 tries in the weekly test |
| the main server stops while the libraries are open | come back with its data | within 30 minutes, at most 5 minutes of bookings lost |

**Your guess.** The site is quick and it's never down. Why does one small change need three weeks?

- **A.** The servers are so busy that nobody dares to change them.
- **B.** Nobody ever said how much is enough, or which wish comes first.
- **C.** The last supplier did careless work, and each change breaks something.

## 2 · The shape, drawn slowly

First, a word that everybody uses and few people explain.

**Software architecture** is the set of decisions that are hard to change later. Which big parts are there? How do they talk? Who owns which data? Two laws from Richards and Ford help here. Everything in software architecture is a trade-off. And *why* is more important than *how*.

If there's always a trade-off, you can't choose a good design before you know what you'd give up. So the method starts with wishes, not with boxes.

```mermaid
flowchart TD
  wish["1. Wishes<br/>fast, secure, scalable"]
  scen["2. Scenarios<br/>each with a number"]
  tree["3. Utility tree<br/>ranked by need and difficulty"]
  cand["4. Three candidate designs"]
  rev["5. Light review<br/>risks and trade-offs"]
  adr["6. Decision record<br/>with reasons"]
  look["7. Look again<br/>when a sign appears"]
  wish --> scen --> tree --> cand --> rev --> adr --> look
  look -- "the world changed" --> scen
```

- Steps 1 to 3 need people from the business. Steps 4 and 5 need engineers. Step 6 needs one person who can write.
- The arrow back is important. A ranking is true for a time, not for ever.

**Which qualities exist?** People forget some, so use a list. The standard ISO/IEC 25010:2023 names nine. This table gives a question for each.

| Quality | A question to ask the client |
|---|---|
| Functional suitability | Does it do the right job, completely and correctly? |
| Performance efficiency | How quick must it be, with how many people, at what cost? |
| Compatibility | Which other systems must it work with? |
| Interaction capability | Can everybody use it, also with a small phone or weak eyes? |
| Reliability | What happens when a part fails, and how fast is it back? |
| Security | Who must never see or change what? |
| **Maintainability** | **What will change most often, and who changes it?** |
| Flexibility | Must it move, grow or shrink? |
| Safety | Can a mistake hurt people or things? |

"Fast, secure and scalable" touches three of the nine. Remember the row in bold. We'll meet it again.

### One request, step by step

Here the "request" is one wish. Let's follow the word "scalable" from the door to the design.

```mermaid
sequenceDiagram
  participant Y as Yashoda
  participant M as Maitreyi
  participant D as Dhananjay
  participant G as Gargi
  Y->>M: It must be scalable
  M->>Y: What grows, and how much?
  Y->>M: Exam month, maybe five times more people
  M->>D: 900 a day, times five. What is that per second?
  D->>M: About 3 pages a second in the busiest hour
  M->>Y: So: exam month, five times more, search under 2 seconds?
  Y->>M: Yes. I would sign that
  M->>G: One scenario, medium need, low difficulty
  G->>Y: Then it should not decide the design
```

A good scenario has **six parts**. This is the holiday wish, written in full.

```yaml
# scenarios/hours-change.yaml
source: a librarian at the main desk            # who starts it
stimulus: the city moves a public holiday       # what happens
artifact: opening hours of all 62 libraries     # which part is touched
environment: a normal working day, site in use  # in which situation
response: site, booking, reminders and search all show the new hours
measure: within 15 minutes, no developer, in 4 of 4 places
```

- The **source** and the **environment** are forgotten most often. "When the server is healthy" and "when half of it is down" are two different wishes.
- The **measure** makes it a test. Without it, you only have an opinion in tidy clothes.

### Its rules

Five rules make this method work. If you break one, you're back to guessing.

1. **No number, no wish.** A rough number that somebody can correct is better than a strong word.
2. **Rank, don't collect.** If everything is important, the team will choose for you, and you won't know it.
3. **Compare at least two designs.** One design with nothing beside it always looks good.
4. **Say what you give up.** If you can't name the cost, you haven't finished looking.
5. **Write the reason down on the same day.** People remember the choice. They forget why.

### Its family

These relatives do a similar job at a different size.

- **Full ATAM**, from the Software Engineering Institute: a careful review with outside reviewers and many stakeholders. It needs several days, and it fits large and costly systems.
- **Light ATAM**: the same questions in one afternoon, with six to eight people. This chapter uses it.
- **Quality workshop**: only steps 1 to 3, before any design exists.
- **Service level objectives**: the same idea for a system that's already running. You measure the promise every day. See [the SLO chapter](#sre-slos).
- **Cloud checklists**, such as the Azure Well-Architected Framework: good questions about a design you already have. They can't tell you which quality matters most to *you*.

## 3 · The day it went wrong

The holiday came on Friday. The website had other plans.

### Why it looked right

Two years ago, the city asked for offers. The paper said "fast, secure and scalable", as such papers do. The supplier asked, "How many users?" Nobody knew. So somebody wrote down a number: one million.

After that, each step was sensible.

- For a million people, you want many small parts that can grow alone. So: 14 services.
- For a system this important, you want a second data centre and 99.99% uptime.
- With so many parts, you must release carefully. So: a big test, and one release night every two weeks.

It answered the question on the paper.

### What happened

Yashoda sent an email to all 62 libraries. She couldn't put a note on the website, because a note is also a release.

| Time | What happened |
|---|---|
| Wed 4 March | The city moves the holiday. Yashoda opens a ticket |
| Mon 16 March | Day 12. The ticket says: *waiting for the test environment* |
| Thu 19 March, 10:00 | All 62 libraries are open. The website says that they're closed |
| Thu 19 March, 20:00 | 41 visitors in the whole city. A normal Thursday has about 5,000 |
| Fri 20 March, 09:50 | All 62 are closed. The website says that they're open. 486 seats are booked |
| Fri 20 March, 10:20 | The first photo of a locked door is on the internet |
| Fri 20 March, 18:00 | 412 people have stood in front of a closed library |
| Wed 25 March | The change is live. It's perfect. It's five days late |

At the main library, a boy and his grandfather had taken two buses to return three books. Yashoda sat down on the steps with them, and wrote the return on the back of a bus ticket.

On the door behind her hung the cardboard clock. It was right.

### The war room

There's no war room at a library that's closed. So they used a chat, and the steps.

```plaintext
#hours-problem                                            Friday

yashoda.nair   10:22  door 1: 14 people. door 2: 9. it has started
tukaram.s      10:23  is the website broken?
support-desk   10:24  no. all 14 services are green
yashoda.nair   10:25  green. there is a line of people at my locked door
maitreyi.j     10:26  what does green measure?
support-desk   10:26  that the servers answer
maitreyi.j     10:27  they do. they answer wrongly, very quickly
nachiket.p     10:29  can we just change it in the database?
lopamudra.b    10:30  which one? I count four places that know the hours
nachiket.p     10:31  four?
lopamudra.b    10:31  site, booking, reminders, search. no name tag on any
dhananjay.r    10:33  2,100 pages in the last hour. it was built for 2.4 million
yashoda.nair   10:36  a man asks if we moved the holiday to annoy him
gargi.v        10:38  what did we ask this system to be good at?
yashoda.nair   10:39  fast, secure and scalable
gargi.v        10:40  and it is
```

### You decide

It's 10:45. Three more holidays are coming before summer. What do you do first?

- **A.** Change the hours by hand in all four databases, right now, and again each time.
- **B.** Pay the supplier for faster releases, so that all 14 services can go live every day.
- **C.** Put one small hours file in front of the site today, and rank all wishes before building anything.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** It feels quick, and three of the four changes work. But the search index is built again each night from the released files. On Saturday the old hours are back in one place. Nobody can say who changed what, and next month you do it again.

**B.** Daily releases are a good thing. But for 14 services this is about five months of work. At the end, a librarian still needs a developer to say "we're closed on Friday". You'd make the wrong road faster.

**C.** This is the best choice. The file is ready the same afternoon, and it can be removed later. It also stops the bigger mistake, which would be a second system built from the same three words.

</details>

## 4 · Finding the cause

On Saturday the team reads everything: the ticket, the contract, a year of requests. Dhananjay brings a calculator. Nachiket brings samosas and an apology to the jar.

### Step 1 · Follow one small change

Tukaram takes the holiday ticket and asks one question again and again: "And then what did it wait for?"

| Part of the journey | Days | Hands-on work |
|---|---|---|
| Waits for the weekly planning meeting | 4 | 0.5 hours |
| Estimate and approval of the cost | 5 | 1 hour |
| Change in four services | 2 | 6 hours |
| Waits for the shared test environment | 3 | 0 |
| Load test for one million users | 2 | 2 hours |
| Waits for the release night | 5 | 1.5 hours |
| **Total** | **21** | **11 hours** |

So 21 days contain 11 hours of work. The rest is waiting. And somebody really did test whether a million people could read the word "Friday".

### Step 2 · Count what people ask for

Next, Lopamudra counts all change requests of the last year.

```sql
SELECT kind, count(*) AS requests
FROM change_request
WHERE created_at >= DATE '2025-03-01' AND created_at < DATE '2026-03-01'
GROUP BY kind
ORDER BY requests DESC;
```

There were 118. The chart shows them by kind.

```mermaid
xychart-beta
  title "Change requests in one year, by kind"
  x-axis ["Hours", "Texts", "Booking rules", "Faults", "Speed"]
  y-axis "Requests" 0 --> 80
  bar [71, 19, 16, 9, 3]
```

- 71 of 118 requests, or 60%, are about opening hours and holidays.
- Only 3 are about speed. The system is excellent at the thing that people ask for least.

### Step 3 · Do the sum that nobody did

Dhananjay needs four lines.

```plaintext
Today:     900 people x 12 pages            =     10,800 pages a day
           busiest hour has 20%  = 2,160    =        0.6 pages a second
Contract:  1,000,000 people x 12 pages      = 12,000,000 pages a day
           busiest hour has 20%  = 2,400,000 =       667 pages a second
```

The system is built for about 1,100 times its real traffic. Exam month brings five times more people. That's 3 pages a second.

"My radio could do that," says Tukaram. The radio doesn't work yet.

### Step 4 · Read the contract with a coloured pen

Maitreyi marks words in the old contract. "Scalable" appears 14 times, "secure" 11 times and "fast" 9 times. "Easy to change" appears zero times.

Then she looks for numbers that belong to a wish. She finds one: a million users. Beside it, somebody has written in small letters, *population of city, to be checked.*

### Red herring: "The supplier did careless work"

Nearly everyone believes this one. The bill was high, the change was late, and the supplier isn't in the room.

So Maitreyi looks at the work itself. There are 2,300 automatic tests, and all of them pass. The site was down for 31 minutes in the whole year, which keeps the 99.99% promise. The code is tidy. The load test really reaches one million.

Then she checks the last 40 changes. Only one caused a fault. **Ruled out.** Careful people built exactly what the paper asked for. That's the uncomfortable part.

### The root cause

**The wishes had no numbers, and nobody ranked them.**

"Fast, secure and scalable" sounds like a decision. It's only a list of nice words. No client has ever asked for slow, unsafe and small.

Four things followed from it:

1. **A guess became a fact.** The population of the city became the number of users.
2. **The loudest quality won.** Growth decided the shape: 14 services, two data centres, big tests.
3. **The real need was silent.** Hours change 71 times a year. Nobody said so, because nobody asked, "What changes most often?"
4. **The price was hidden.** Each extra part made a change slower. No page said, "We buy growth, and we pay with speed of change."

The cardboard clock had it right. The thing that changes most often must be the easiest thing to change.

## 5 · The better shape

Phase A takes one afternoon. Phase B takes five months, and it begins without a computer.

### Phase A · Stop the pain

This is what happens between Friday noon and Tuesday. Each action helps, and each one has a price.

| Action | Side effect |
|---|---|
| The web server in front of the site reads one small file, `hours-override.json`, and shows it as a banner. That needs no release. Two librarians may change it | Now there are five places that know the hours. The file gets an end date: 30 September |
| No seat bookings on a day that's in the file | Six people had good reasons to book, and must phone |
| A message to everybody who booked for Friday, with an apology | 74 people write back. Nine are funny, two are poems |
| No new features until the wishes are ranked | The mobile app waits for six weeks |

### Phase B · Change the shape

The first four parts change how the library decides. The last three change the system.

**1. Turn wishes into scenarios.**

Eight people meet for half a day: Yashoda, two librarians, a student, the two developers, Tukaram and Maitreyi. They write 23 wishes on cards. Maitreyi asks "how will we know?" 23 times. Some cards say the same thing in other words, so nine scenarios remain.

**2. Rank them in a utility tree.**

A **utility tree** splits "a useful system" into qualities, and each quality into scenarios. Every scenario gets two letters. The first is how much the business needs it. The second is how hard it is to build. H is high, M is medium, L is low. Here are five of the nine.

```mermaid
flowchart LR
  root["A useful<br/>library site"]
  m["Easy to change"]
  s["Security"]
  r["Reliability"]
  p["Speed and size"]
  m1["Holiday live in 15 minutes<br/>H, M"]
  s1["Nobody sees another<br/>member's loans: H, M"]
  r1["Back in 30 minutes<br/>M, L"]
  p1["Exam month, five times<br/>more people: M, L"]
  p2["One million people a day<br/>L, H"]
  root --> m --> m1
  root --> s --> s1
  root --> r --> r1
  root --> p --> p1
  p --> p2
```

- Scenarios with **H first** decide the design. Look at them with great care.
- **"L, H"** is a warning: little need and hard to build. The old system was made for this one card.

To get honest ranks, each person had five paper dots. You can't put a dot on everything if you only have five. The million got no dots at all.

**3. Put a price on each nine.**

**Availability** is the share of time in which the system works. People like to write 99.99%, because it looks like a good school mark. This table shows how much time each promise allows for faults.

| Promise | May be down in a year | What it usually needs |
|---|---|---|
| 99% | 87.6 hours | One server, somebody looks in the morning |
| 99.5% | 43.8 hours | One server, a tested backup, an alarm |
| 99.9% | 8.8 hours | A second copy that takes over by itself |
| 99.99% | 53 minutes | Copies in separate buildings, changes without a stop, people ready day and night |

Each step down the table cuts the allowed time by half or much more. The cost usually goes up much faster than the number.

There's also a trap. If a page needs 14 services in a row, and each one fails on its own 0.1% of the time, the page works 0.999^14 = 98.6% of the time. More parts can mean *less* uptime.

Yashoda chooses 99.5%, counted only while the libraries are open. That's 60 × 52 = 3,120 hours, so about 16 hours a year may fail. "At three in the morning, nobody may enter our reading room anyway," she says.

**4. Compare three designs, and look for trouble.**

Five scenarios get a weight from 1 to 5. Each design gets marks from 1 to 5. The number is weight times mark.

| Scenario (weight) | Keep the 14 services, tidy up | One application, one database | Buy a ready library product |
|---|---|---|---|
| Holiday in 15 minutes (5) | 2 → 10 | 5 → 25 | 4 → 20 |
| Loans stay private (5) | 4 → 20 | 4 → 20 | 4 → 20 |
| Search in exam month (3) | 4 → 12 | 4 → 12 | 3 → 9 |
| Back in 30 minutes (3) | 4 → 12 | 3 → 9 | 4 → 12 |
| Two developers can run it (4) | 1 → 4 | 5 → 20 | 3 → 12 |
| **Sum, out of 100** | **58** | **86** | **73** |

A sum isn't a decision. It's the start of a good quarrel. So they do a **light ATAM**: they walk each important scenario through the winning design, and sort what they find.

| Finding | Kind | What they do |
|---|---|---|
| If hours are kept in a cache for a day, pages are quicker and the holiday is late | **Trade-off point**: one choice pulls two qualities apart | Keep hours in the cache for 5 minutes |
| The speed of search depends on one index | **Sensitivity point**: one choice controls one quality | Test the index with exam-month data |
| Nobody has ever restored the backup | **Risk** | Practise it once a month |
| 3 pages a second on one server | **Not a risk** | Write it down, so that nobody worries again |

**5. Sort the doors.**

A **one-way door** is a decision that's very hard to take back. A **two-way door** can be undone cheaply. Amazon's 2015 letter to shareholders made these words popular. It warns that growing companies often use the slow process for most decisions, also for easy doors.

| Decision | Door | So they... |
|---|---|---|
| Who owns the data about members | One-way | Take two weeks, and ask a lawyer |
| Database kind | Nearly one-way | Test for three days with realistic data |
| One application or 14 services | Costly, but possible both ways | Decide in the workshop, write an ADR |
| Colour of the "closed" sign | Two-way | Let the student choose. It's orange |

**6. Make the hours data, not code.**

This is the heart of the new system. The hours live in one table. An empty time means "closed".

```sql
CREATE TABLE hours_exception (
  library_id  text        NOT NULL,          -- 'ALL' means every library
  day         date        NOT NULL,
  opens_at    time,                          -- both times empty = closed
  closes_at   time,
  reason      text        NOT NULL,
  changed_by  text        NOT NULL,
  changed_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (library_id, day),
  CHECK ((opens_at IS NULL) = (closes_at IS NULL)),
  CHECK (opens_at IS NULL OR opens_at < closes_at)
);
```

One function gives the answer to everybody who asks: site, booking, reminders and search.

```python
from datetime import date

NORMAL = ("10:00", "20:00")

def hours_for(library: str, day: date, exceptions: dict):
    """Return (opens, closes), or None when the library is closed."""
    for scope in (library, "ALL"):            # one library beats the general rule
        if (scope, day) in exceptions:
            return exceptions[(scope, day)]
    return None if day.weekday() == 0 else NORMAL     # 0 = Monday

moved = {("ALL", date(2026, 3, 20)): None}
print(hours_for("main", date(2026, 3, 19), moved))    # ('10:00', '20:00')
print(hours_for("main", date(2026, 3, 20), moved))    # None
```

- To move a holiday, the librarian removes one row and adds another. She sees a preview, and then presses save.
- Each row keeps the name and the reason. Next year, somebody will ask.

**7. Write the decision down.**

An **ADR** is one or two pages about one decision: the situation, the choice, and what follows, good and bad. You'll find this one in [the project section](#h-use-it-in-your-own-project).

> **Wait, why this?** Nachiket asks: *"What if they really get a million users one day? Then we must build it all again."*
>
> **Reasons and costs** (Dhananjay, pencil on paper):
> - **We'd see it coming.** From 3 to 667 pages a second is a long road. An alarm at 30 should warn us in time.
> - **Waiting is free, building isn't.** The unused size cost about ₹4 lakh each month, and 21 days for each change.
> - **One tidy application can be copied.** Several copies behind a load balancer go a long way before you need a new shape.
> - *When the other option is better:* you have a signed date for a huge launch, or your growth is already steep and measured. Then design for that number, because it's a real number.

### The design after

The new system is small enough to draw on a napkin.

```mermaid
flowchart TD
  reader["Reader with a phone"]
  lib["Librarian"]
  app["Library application<br/>search, booking, loans"]
  hours["Hours page of the app<br/>preview, then save"]
  job["Reminder job<br/>every evening"]
  db[("One database<br/>hours, loans, seats")]
  bak[("Backup in a<br/>second building")]
  reader --> app
  lib --> hours --> db
  app --> db
  job --> db
  db -- "every 5 minutes" --> bak
```

- The site, booking, search and reminders all read the same hours.
- There's one application and one small job. Two developers can keep both in their heads.
- The backup in a second building is there for the 30-minute scenario, not for growth.

### Did it work?

The new system went live in the last week of August. The old site stayed ready for two more weeks, as a way back. These are the numbers after its first month.

| Measure | Before | After |
|---|---|---|
| Change the hours of one day | 21 days | **9 minutes** |
| Who does it | 4 developers, one release night | 1 librarian, with a preview |
| Search, 95 of 100 are faster than | 1.9 s | 1.1 s |
| Parts to run | 14 services, 5 databases | 1 application, 1 job, 1 database |
| Running cost a month, illustrative | ₹4,60,000 | ₹58,000 |
| Uptime while open | 99.99% | 99.86% |

**What got worse.** Uptime fell, and that was a choice. In September the server stopped, and the site was away for 22 minutes. The old system would have hidden that fault.

And on the third day, a librarian closed all 62 libraries with one click. It lasted 11 minutes. She had wanted to close one. That's why there's a preview now, with a map and a number: *You're about to close 62 libraries.*

## 6 · Same shape, five other places

The method is the same each time. The scenarios that win are always different.

### Scenario 1 · Health: a laboratory for blood tests

A laboratory sends 6,000 results a day to 240 doctors. The wish on paper is "always available". In the workshop, a doctor says something else: "I can wait an hour. I can't get the wrong person's result."

So the top scenario is about being correct. When two patients have the same name and birthday, the system must stop and ask, in 100 of 100 tests. The second one is about privacy. Uptime comes third, because a doctor can phone.

The method fits well here, because strong words hide a clear order. What changes is the review: someone from the laboratory must walk through each step, and a data protection officer joins. Write down who may see what, and test it.

Watch out for one thing. In health, some scenarios aren't ranked at all. The law has already decided them. Put those in a separate list called "must", and rank only the rest.

### Scenario 2 · Games: a puzzle game before its launch

A studio of 14 people launches a mobile puzzle game in ten weeks. Maybe 2,000 people will play. Maybe a famous streamer will laugh at it, and there'll be 500,000 by Sunday.

Here, nobody can give one number. So write the scenario with a range: "When players grow from 2,000 to 500,000 in two days, new players may wait in a line, but nobody loses progress."

So waiting is allowed, and losing isn't. The team keeps saved games in a store that grows easily, and puts a simple waiting page in front of the rest.

Most other choices are two-way doors, so they take them in minutes. What to watch: the cost at the top of the range. Dhananjay would ask for one more scenario, "When half a million people come, we spend no more than X a day."

### Scenario 3 · Factory: labels on a biscuit line

A biscuit factory prints a date on 300 packets a minute. The printer asks a server for the text. "The server must be fast," says the plant manager.

The scenario shows the real need. When the network is gone, the line must print correct labels for at least two hours, because stopping the ovens spoils a whole batch. Speed was never the problem. The *distance* was.

So the design changes. The label rules live on a small computer beside the line, and the server only sends updates. There's a price: 12 small computers now need care, and one could have old rules.

That gives a second scenario: "When a recipe changes, no packet leaves with the old allergy text." It's a safety question, the ninth quality on the list. People often forget that one. In a factory, ask it first. For this kind of shape, see [the milk that phoned home](#atl-c15).

### Scenario 4 · Internal tool: a lunch list for twelve people

An office of 12 people wants a small tool: who eats in the office tomorrow? A keen new architect reads this chapter. She plans a workshop, a utility tree with nine qualities, a review with outside guests, and three ADRs.

**Here the method looks right, and it's wrong.** Nearly every decision is a two-way door. If the tool is bad, they'll replace it on Thursday. The workshop would cost more hours than the tool could ever save.

The better choice is a shared spreadsheet with a column for each day. If it's still in use after a month, and it hurts somewhere, spend one hour on a small web form.

Keep only one piece of the method: ask, "What would make us sorry?" For lunch, there's one honest answer. Somebody has a nut allergy. So that column gets a bold title, and a person checks it. Everything else may be wrong, and nobody will suffer.

### Scenario 5 · Public service: tax forms in the last week

A city collects property tax online. In 51 weeks of the year, 1,500 people a day use the site. In the last week, it's 90,000 a day. The wish says "highly scalable", and this time it's true.

The scenario needs its environment: *the last evening before the deadline, with 40% of the day's visitors in three hours*. That's the only time that counts. A test on a quiet Tuesday in June proves nothing.

Two qualities now pull against each other. Security wants one more check at login. The last evening wants fewer steps. The team doesn't choose by feeling. They test the login with the full load, and measure how many people give up.

What to watch: the cheapest answer may not be technical. If the city moves the deadline for each district by some days, the peak falls. A good architect writes that option on the list, too.

## 7 · A new page in the Atlas

It's the last Monday of September. The libraries are closed, and Yashoda is on the stairs again.

This time she has brought no folders. She has a paper bag of sweets, and the cardboard clock.

"The city moved another holiday," she says. "On Saturday evening. I was at a wedding." She takes out her phone and shows how she did it, between the soup and the rice. "Nine minutes. Six of them were for finding my glasses."

Gargi opens the Atlas at the first page. Everybody expects her to draw boxes. Instead, she draws a clock with two paper hands.

"No shape?" asks Nachiket.

"This page comes before the shapes. What do we write?"

They write it together:

> *Before you choose a shape, ask what changes most often, and who changes it. Give each wish a number. Then put them in a line. The first two will show you the design.*
>
> *Costs: half a day, and the courage to say which wish is last.*

"One thing I still don't understand," says Nachiket. "What if the client asks how big it should be?"

Six heads turn. He looks at the jar. You can see him thinking.

"It depends on the busiest hour," he says slowly. "If it's 3 pages a second, one server. If it's 600, we talk again."

Nobody pushes the jar. It holds four rupees, and all four are his. He's prouder of the rupee that he kept.

Yashoda leaves the cardboard clock on the shelf beside the jar. *We open again at...* The hands point to ten.

Then there's a strange noise on the stairs. A long paper tube is trying to come round the corner. Behind it, somewhere, there's a man.

"Good morning," says the tube. "I'm from Safed Laundry. I've brought our architecture diagram. Do you have a bigger table?"

**→ Next: [Chapter 2 · The drawing nobody could read](#atl-c02)**

## When to choose it, and when not

This table helps you decide how much of the method you need.

| Sign | Points to this method | Points to something else |
|---|---|---|
| The wishes are words without numbers | Yes. Start with scenarios | |
| Two important people want different things | Yes. The ranking makes it visible | |
| The choice costs months to undo | Yes, with a real review | |
| The choice can be undone this week | | Try it, look at the result, move on |
| Nobody knows if people want the product at all | | A small test with real users first |
| The system runs, and people quarrel about its quality | Partly | Measure it with [service level objectives](#sre-slos) |
| Life, large sums or the law are involved | Only as a start | A full ATAM, a risk analysis, and specialists |

**The first signs that your ranking is out of date:**

- A new kind of customer arrives, and none of your scenarios speaks about them.
- One kind of change request grows month after month.
- People start to say "but we decided that long ago", and nobody can find the paper.

The next step is small. Take the old tree to a one-hour meeting, and ask only one question: "What would we rank differently today?"

## Use it in your own project

You can start on Monday with paper and one free hour.

1. Write down the three quality words your team uses most. Put a number beside each. Write "guess" if it's a guess.
2. Take last year's change requests. Sort them by kind, and count them.
3. Follow one small change from request to user. Write down each time it waits.
4. Work out your busiest hour in requests per second. Compare it with what you've built.
5. Give six people five paper dots each, and let them rank the scenarios.
6. Write one ADR for the most expensive decision you've already made. Ask an old colleague why it was made.

Here's the ADR of the library, ready to copy.

```markdown
# ADR-0001: One application with one database for the library site

Status: accepted, 14 April 2026. Decided by: Yashoda Nair, with the two developers

## Context
62 libraries, 900 people a day, 3 pages a second in exam month.
60% of all change requests are about opening hours. Today such a change takes 21 days.
Two developers must be able to run everything.

## Decision
We build one application and one database. Opening hours are data, edited by librarians.
We promise 99.5% uptime while the libraries are open.

## Consequences
+ A holiday is live in 15 minutes, without a developer.
+ One thing to run, one place that knows the hours.
- If the server stops, the whole site stops. Goal: back in 30 minutes.
- We can't serve one million people a day. Nobody needs it today.

## When we look again
More than 30 pages a second for a week, or more than 6 developers.
```

This small check guards the method itself. It fails when somebody adds a scenario without a number.

```python
import re

PARTS = ["source", "stimulus", "artifact", "environment", "response", "measure"]

def problems(name: str, scenario: dict) -> list[str]:
    found = [f"{name}: '{p}' is missing" for p in PARTS if not scenario.get(p)]
    if scenario.get("measure") and not re.search(r"\d", scenario["measure"]):
        found.append(f"{name}: the measure has no number")
    return found

good = dict(source="librarian", stimulus="holiday moves", artifact="hours",
            environment="normal day", response="all places show it",
            measure="within 15 minutes, 4 of 4 places")
bad = dict(good, measure="very fast")

assert problems("hours", good) == []
assert problems("search", bad) == ["search: the measure has no number"]
print("scenarios OK")
```

Run it on the scenario files each time somebody changes them. Later, each important scenario gets its own test. For the library, a test changes the hours at night and checks all four places.

These tools can help. Names and features change, so check the current docs.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Questions about a design | Azure Well-Architected Review | arc42 quality model | The nine qualities on a sheet of paper |
| Write decisions down | A repository in Azure Repos or GitHub | MADR templates, adr-tools | A folder called `decisions` |
| Test speed scenarios | Azure Load Testing | k6, Locust, JMeter | A script and a stopwatch |
| See the real busiest hour | Application Insights | Prometheus, Grafana | Count lines in the web server log |

## In plain English

Think of an aunt who buys a car for the family.

She goes to the shop and says, "I need a strong, fast and safe car." The seller is honest and kind. He sells her a rescue truck for the mountains. It's strong, it's fast, and nothing can hurt it.

The next morning, she drives to the vegetable market. The street is two metres wide. The truck isn't. Each day she parks far away and carries the onions home, in the safest car of the whole city.

What should the seller have asked? "Where did you drive last month?" She'd have said: "To the market, 26 times. To the mountains, never." He'd have known the answer before she finished the sentence.

**Where this example does not fit:** you can sell a truck and buy a small car in one weekend. A system has data, people and habits inside, so changing it costs much more. That's why the question must come first.

## How to use this in an interview

The question often sounds like this: **"Design a system that's scalable and highly available."** It's a test. They want to see if you start to draw.

**Things to say:**

1. "Before I draw, may I ask for numbers? How many people come in the busiest hour, and what does a bad minute cost?"
2. "I'd write the top three wishes as scenarios with a measure. Then I'd ask you to rank them."
3. "This design gives us X, and we pay with Y. I'd accept that, because Z is ranked first."
4. "This part is a one-way door, so I'd test it before we decide. The others we can change later."
5. "I'd record the reason and the sign that would make us look again."

| Red flag | Strong answer |
|---|---|
| "I'd use microservices, because they scale." | "At 3 pages a second, one application is enough. I'd look again at 30." |
| "We need 99.99%." | "That allows 53 minutes a year. Who needs it at night, and who pays for it?" |
| "It depends." | "It depends on how often the rules change. If it's weekly, I'd make them data. If it's yearly, code is fine." |
| "All these qualities are important." | "They are. If two of them disagree, this one wins." |

**A follow-up question:** *"The client refuses to rank. They say everything is priority one. What do you do?"*

A strong answer: "I'd stop asking for ranks, and offer choices. 'With this budget, you can have a holiday live in 15 minutes, or a site that survives a lost data centre. Which one do you want in the first release?' People find it hard to rank words. They're good at choosing between two real things."

## Check your understanding

Eight questions. Three of them ask you to choose, and to say why.

1. **Why was "a million users" in the contract?**

<details><summary>Answer</summary>

Nobody knew how many people would use the site. Somebody wrote down the population of the city, and nobody checked it. A guess without a label turned into a fact.

</details>

2. **Name the six parts of a quality scenario.**

<details><summary>Answer</summary>

Source, stimulus, artifact, environment, response and response measure. In simple words: who starts it, what happens, which part is touched, in which situation, what the system does, and how you measure it.

</details>

3. **A scenario in the utility tree is marked "L, H". What does it tell you?**

<details><summary>Answer</summary>

The business needs it little, and it's hard to build. Don't let it shape the design. Write down that you've decided against it, and which sign would change your mind.

</details>

4. **A page needs five services in a row. Each one works 99.9% of the time. How often does the page work?**

<details><summary>Answer</summary>

0.999^5 = 99.5% of the time, if the faults are independent. That's about 44 hours a year without the page, although each service alone is down for less than 9 hours.

</details>

5. **Which shape would you pick, and why? A town museum sells 200 tickets a day online. It has one developer. The prices change each month.**

<details><summary>Answer</summary>

One application with one database, or a ready ticket product. The load is tiny, and one person must run it. Prices change often, so they must be data that the museum can edit. Nothing here points to several services.

</details>

6. **Which shape would you pick, and why? A payment company has 40 developers in six teams. The checkout must stay up when the reports are being changed.**

<details><summary>Answer</summary>

Separate at least the checkout from the reports, so that one can fail or be released without the other. A few large services may be enough. The reasons are the uptime scenario and the number of teams, not the word "modern". See [a house with inner walls](#atl-c04) and [forty services, eleven people](#atl-c07).

</details>

7. **What's the difference between a sensitivity point and a trade-off point?**

<details><summary>Answer</summary>

At a sensitivity point, one choice strongly controls one quality, such as an index that decides the search speed. At a trade-off point, one choice moves two or more qualities in different directions. The cache time is one: longer is quicker, but the holiday shows up late.

</details>

8. **Which way of deciding would you pick, and why? The team must choose (a) a button text and (b) the format of all customer numbers for the next ten years.**

<details><summary>Answer</summary>

The button is a two-way door. One person decides today, and you look at the result. The customer number is close to a one-way door, because it spreads into every other system. Compare options, ask the neighbours, and write an ADR.

</details>

## Key takeaways

- **"Fast, secure and scalable" isn't a requirement.** It's a wish without a number, and somebody will guess the number for you.
- **Ask what changes most often, and who changes it.** At the library, it was 60% of all requests, and no contract mentioned it.
- **A quality scenario has six parts.** The measure turns it into a test.
- **Rank with few dots.** The wish at the bottom is as useful as the one at the top.
- **Every nine has a price.** Buy the uptime that people really need, in the hours when they need it.
- **Spend your time on one-way doors.** Walk quickly through the others.
- **Finish the sentence.** "It depends on X; if X, then A; if not, B" is an architect's most useful line.

## What next?

- **Next chapter:** [The drawing nobody could read](#atl-c02). You know what to build. Now you must show it to other people.
- **Go deeper on this site:**
  - [ADRs and RFCs](#ea-adr-rfc), with full examples and the life of a decision.
  - [Service levels and error budgets](#sre-slos), for measuring a promise in a running system.
  - [Numbers every architect needs](#sd-numbers), for sums like Dhananjay's.
  - [The architecture review checklist](#ea-templates/h-21-architecture-review-checklist), ready to copy.
- **Talk about it with your team:**
  - Which change do our users ask for most often, and how long does it take?
  - Which number in our design was once a guess?
- **Course map:** [The Architecture Atlas](#atl-story)

## Sources

- Richards and Ford, Fundamentals of Software Architecture, 2nd edition: https://nealford.com/books/SAF2e.html
- ISO/IEC 25010:2023, product quality model: https://www.iso.org/standard/78176.html
- arc42 quality model, what changed in the 2023 edition: https://quality.arc42.org/articles/iso-25010-update-2023
- Quality attribute scenarios and utility trees (InfoQ): https://www.infoq.com/articles/atam-quality-attributes
- Software Engineering Institute, ATAM report (2000): https://www.sei.cmu.edu/documents/629/2000_005_001_13706.pdf
- Michael Nygard, Documenting architecture decisions (2011): https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions
- Amazon, 2015 letter to shareholders, on one-way and two-way doors: https://www.sec.gov/Archives/edgar/data/1018724/000119312516530910/d168744dex991.htm
- Microsoft, Maintain an architecture decision record: https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record
- Microsoft, What is the Azure Well-Architected Framework: https://learn.microsoft.com/en-us/azure/well-architected/what-is-well-architected-framework
