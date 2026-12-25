---
title: Vidya Loans · Ch 3 · One rule in four places
track: The Architecture Atlas
date: 2026-12-23
summary: The same student, the same loan, the same day, and two different late fees. A very fat office cat holds the answer.
guess: A
decide: B
---

A student sends two photos of the same loan. In one she owes nothing. In the other she owes ₹100. This chapter goes inside one application and asks a simple question: where do the rules live?

## Learning objectives

After reading this page, you'll be able to:

- Explain layered, hexagonal, clean, onion and vertical slice designs, and draw each one from memory.
- Choose a different inside for each module, with two questions instead of taste.
- Give a business rule one home, and turn screens, jobs and databases into adapters around it.
- Test the rules of your system in less than a second, with no database.
- Guard the design with a small test that fails when somebody makes a hole in it.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Vidya Loans changes its rule for late fees. The rule was written in four places: the screen, the service, a SQL procedure and a night job. Three were changed. The night job was missed, because its author had used the word "penalty" and everybody searched for "late fee". So 1,260 students got a wrong fee.

The team gives the money back first. Then it gives the rule **one home**: a small piece of code that knows nothing about screens or databases. The four old copies now ask, and don't calculate.

The team doesn't do this everywhere. Fees get a hexagonal inside. Applications get vertical slices. The list of colleges stays a plain form over a table. **Choose the inside per module, by how hard the rules are and how often they change.**

This card sums up the shape.

| Card | Layered monolith | Hexagonal or clean inside | Vertical slices inside |
|---|---|---|---|
| What it is | Code sorted by technical job: screen, logic, data | Rules in the middle, everything else plugs in around them | Code sorted by feature: one folder for each thing a user can do |
| Best for | Small systems with simple rules | Hard rules that change and must be right | Many features that differ a lot from each other |
| Avoid it when | Each change touches every layer | The module only saves and shows data | The team doesn't clean up repeated code |
| Team it suits | 1 to 8 people, any level | People who like tests and clear words | People who can see when code needs tidying |
| Where it runs | One process, one database | Inside any process: a monolith, a service, a phone | Inside any process |
| Hard part | Keeping rules out of the screen and the database | Not adding ports that nobody needs | Seeing when two slices share a real rule |
| First sign you've outgrown it | One rule change touches three layers | Most ports only pass data through | The same rule appears in a third slice |
| Simple to build | 5 of 5 | 3 of 5 | 4 of 5 |
| Easy to change | 2 of 5 | 4 of 5 | 5 of 5 |
| Easy to test | 3 of 5 | 5 of 5 | 4 of 5 |
| Grows with load | 2 of 5 | Not decided by the inside | Not decided by the inside |
| Stays up | 2 of 5 | Not decided by the inside | Not decided by the inside |
| Fast for the user | 3 of 5 | Not decided by the inside | Not decided by the inside |
| Low cost | 5 of 5 | 4 of 5 | 5 of 5 |

The marks are Naksha House's own judgement for a normal case. Your case may differ.

> **Related tracks:** [Layered, hexagonal and clean in C#](#dp-layered-hexagonal-clean) · [The layered monolith on Azure](#arch-monolith-layered) · [What a monolith really is](#services-monolith) · [Structuring the inside, a selection table](#dp-selection-matrix/h-structuring-the-inside)

## Words you need

These words describe the inside of one application.

| Word | Simple meaning |
|---|---|
| Business rule | A decision that the business would make even with paper and a pen |
| Domain | The part of the world that the software is about; here, student loans |
| Core | The code that holds the business rules and nothing else |
| Port | A small interface that the core defines: what it offers, or what it needs |
| Adapter | Code that connects a port to a real thing, such as a web page or a database |
| Driving side | The things that start an action: a user, a timer, a test |
| Driven side | The things that the core calls: a database, a bank, an email service |
| Use case | One action that the system does for somebody, from start to end |
| Vertical slice | All the code for one use case, kept together |
| Transaction script | One simple procedure for each request: read, decide, save |
| Dependency rule | Code inside never mentions code outside |
| Stored procedure | A program that lives and runs inside the database |

## 1 · The client at the door

**Thursday, 11 June, 10:15. Naksha House, Bhopal.**

Below the office, somebody is hitting a bicycle wheel with a hammer. Sarah comes up the stairs. There are cat hairs all over her black jacket.

"You have a cat," says Suresh. He's holding the back of an old radio.

"The office has one. Her name is Interest, because she grows every month." Sarah sighs. "The vet said one meal a day. So we put up notices, one in each room."

"What do they say?" asks Sunita.

"The hall says once a day. The kitchen says twice. Accounts says *never feed the cat*. The meeting room says *poor cat, please feed her*."

"And which one does the cat follow?"

"All of them," says Sarah.

She is the product head. Vidya Loans gives loans to students, and they pay back a small part each month. If a part comes late, there's a late fee. On 1 June, that fee became kinder.

"The old fee was ₹25 for each late day, up to ₹500," she says. "Now the first seven days are free. From day 8 it's ₹15 a day, up to ₹300. Two sentences. Do you know how long it took us to change two sentences?"

"A week?" says Rohan.

"Twenty-three working days."

Rohan opens his laptop so fast that his tea jumps. "You need clean architecture. Everywhere. I read about it on Monday."

"What did you read last Monday?" asks Sunita.

"...Event sourcing."

These are the numbers that Sarah brought.

| Metric | Value |
|---|---|
| Active loans | 42,000 |
| Parts due on the 5th of June | 30,000 |
| Of these, late | 4,200, which is 14% |
| Late students who pay in the app | 2,310 |
| Late students who pay at a bank counter | 630 |
| Late students with auto-debit | 1,260 |
| Changes to the fee rule | 6 a year; the last one took 23 working days |
| Developers | 9, in one team |
| The system | One web app, one service, one PostgreSQL database, one night job |
| Automatic tests | 1,140, and they take 14 minutes |

Auto-debit means that Vidya Loans asks the bank for the money. If there's not enough in the account, a night job asks again on day 4 and on day 12.

Then Shweta asks her usual question. "You want it to be easy to change. How will we know?"

Together they give the wish numbers.

| When... | the system must... | measured by... |
|---|---|---|
| the product head changes a number in the fee rule | use it everywhere, from the chosen date | 3 working days or less from request to live, 1 place in the code |
| a student asks for the fee in the app, at a counter or by auto-debit | give the same answer | 0 differences in a check of all late loans each night |
| a developer changes the fee code | say within seconds if a known case is now wrong | all fee cases run in under 5 seconds, with no database |

At the door, Sarah remembers something. "Oh, a small thing. A student sent us these on Tuesday."

She shows two photos. A nursing student in Latur took them on the same morning. In the first, the app says: *4 days late. Fee: ₹0.* In the second, a message says: *₹100 late fee booked.*

"Support gave the ₹100 back," says Sarah. "They say it's an old version of the app."

Sunita draws a small circle around the ₹100 with her carpenter's pencil, and says nothing. They agree to meet again in a week.

Later she'll call it the most expensive quiet week of her career.

**Your guess.** The same student, the same loan, the same day, and two different fees. Why?

- **A.** The fee rule lives in more than one place, and the places don't agree.
- **B.** Her phone runs an old version of the app, so it shows an old rule.
- **C.** The bank tried the debit twice, so two different fees came together.

## 2 · The shape, drawn slowly

There's no single right inside for an application. There are four common ones. We'll draw them with one small job: *a student pays a late part, and we work out the fee.*

**First way: layers.** You sort the code by its technical job. The screen shows, the service decides, the data layer stores. Each layer calls the one below it.

```mermaid
flowchart TD
  ui["Screen<br/>shows and asks"]
  svc["Service<br/>decides the fee"]
  data["Data access<br/>reads and writes"]
  db[("Database")]
  ui --> svc --> data --> db
```

- Everybody knows this shape. A new colleague finds the way on day one.
- A test of the fee often needs a database, because the service depends on the data layer.
- Nothing stops a rule from moving up into the screen, or down into the database.

**Second way: hexagonal, also called ports and adapters.** Alistair Cockburn described it. His aim was that a program can be driven equally by a user, another program or a test, and can run without its real database. Rules sit in the middle. The middle says what it needs through **ports**. The outside world plugs in with **adapters**.

```mermaid
flowchart TD
  app["Student app"] --> web["Web adapter"]
  timer["Night timer"] --> job["Job adapter"]
  test["Automatic test"] --> p1
  web --> p1["Port: collect a late fee"]
  job --> p1
  p1 --> core["Core<br/>the fee rule"]
  core --> p2["Port: the ledger"]
  p2 --> sql["Database adapter"]
  p2 --> paper["Pretend ledger<br/>for tests"]
  sql --> db[("Database")]
```

- The app, the timer and the test **drive** the core. The ledger is **driven** by it.
- A test is just one more driver. It plugs in where the web page plugs in.
- The six sides mean nothing. The drawing only needed room.

**Third way: vertical slices.** You sort the code by feature. "Collect a late fee" is one folder, with its own request, decision and query. "Upload a mark sheet" is another folder. Jimmy Bogard, who made the idea popular, says it like this: little coupling between slices, much inside a slice.

**Fourth way: a transaction script.** One procedure does the whole job for one request: read the row, decide, save the row. For a list of college addresses, that's all you need.

### One request, step by step

Here's the late part of our nursing student, in the hexagonal version. The night job starts it, but the web page would take the same road.

```mermaid
sequenceDiagram
  participant J as Night job adapter
  participant C as Core, collect late fee
  participant L as Ledger port
  participant D as Database adapter
  J->>C: charge loan L-1 for 9 June
  C->>L: when was it due?
  L->>D: read the row
  D-->>C: 5 June
  C->>C: 4 days late, 7 free
  C-->>J: fee is 0
  J->>J: take the part, no fee
```

- The adapter translates. The core asks its port, and doesn't know that a database answers.
- The core decides. This is the only place with a 7 in it.

### Its rules

A design is hexagonal, clean or onion only if these rules hold. The names of the folders don't matter.

1. **Dependencies point to the middle.** The core never imports the web framework, the database library or a bank's client.
2. **The core owns the ports.** It names them in business words: `due_date`, not `select_row`.
3. **Adapters translate, and never decide.** An `if` about money inside an adapter is a warning.
4. **One place puts it together.** At the start of the program, a small piece of code chooses which adapter goes in which port.
5. **You can run the core alone.** If a test of the rule needs a network, the design isn't there yet.

### Its family

These relatives look alike in a meeting. The difference is one line each.

| Relative | The difference |
|---|---|
| Layered | Sorted by technical job; the rules sit on top of the database |
| Hexagonal | Only two areas, inside and outside; ports between them |
| Onion (Jeffrey Palermo) | The same direction, drawn as rings, with the domain model in the centre |
| Clean architecture (Robert C. Martin) | Rings with names: entities, use cases, interface adapters, frameworks |
| Vertical slices | Sorted by feature; a slice can be hexagonal or a script inside |
| Transaction script | No middle at all; one procedure for each request |

Hexagonal, onion and clean share one idea, the dependency rule. For the full C# version of each, read [Layered, hexagonal and clean](#dp-layered-hexagonal-clean/h-how-these-patterns-combine).

## 3 · The day it went wrong

One photo was a small thing. Eight days later it had 1,259 friends.

### Why it looked right

Nobody decided to write the fee rule four times. Each copy was a kind act.

- **The service** came first. It calculates the fee when a student pays in the app.
- **The screen** got a copy, so that the student sees the fee before she presses Pay.
- **The SQL procedure** came with the bank counters. The bank could only call the database, and the contract was due in two weeks.
- **The night job** came from a supplier. It runs on another machine, so its author wrote the rule there too.

Each copy was right on the day it was written. And in May, a developer searched for "late fee", asked a colleague, and changed each place that turned up, with care.

### What happened

The rule started on 1 June. Look at how quiet the first two weeks are.

| Time | Event |
|---|---|
| 1 June | The new rule goes live. All tests are green |
| 5 June | 30,000 parts are due. 4,200 aren't paid |
| 9 June, 02:10 | The night job asks the bank again, on day 4. It gets the part from 840 students, and books a fee of ₹100 for each |
| 9 June, 09:20 | A nursing student sends two photos. Support gives back ₹100 and closes the case |
| 11 June | Sarah's first visit to Naksha House |
| 17 June, 02:10 | The night job asks again, on day 12. It gets the part from 420 more students, and books ₹300 for each |
| 17 June, by 18:00 | 96 messages about fees. One is from a father who has made a table |
| 18 June, 10:00 | The team from Naksha House sits in the war room in Indore |
| 19 June, 02:10 | The next run is planned: 380 parts that were due on 15 June |

### The war room

In the meeting room, under the notice *poor cat, please feed her*, lies Interest. She takes up two chairs.

```plaintext
#fees-do-not-match                                       Thursday 18 June

sarah          10:02  96 students. every one has two numbers from us
sunita         10:03  which number is right?
sarah          10:04  the app. day 4 is free, day 12 is 75 rupees
nisha          10:06  and who wrote the 300 in the ledger? who owns that number?
sarah          10:07  the service calculates fees. I've seen the code
nisha          10:09  the service didn't write this row. it says "nightly_agent"
suresh         10:10  who wakes up when nightly_agent breaks?
sarah          10:11  nobody. it has never broken
suresh         10:11  that's what my radio said, too
shweta         10:13  its tests are green, too
manoj          10:15  it runs again tonight at 02:10. 380 students
rohan          10:17  I can change the numbers in the job by lunch
sunita         10:18  you can. how many places will know the rule then?
rohan          10:19  more than one. but all correct
sunita         10:19  like the four notices, on the day you wrote them
```

### You decide

It's Thursday, 10:20. The job runs tonight at 02:10, for 380 students. What do you do before then?

- **A.** Correct the numbers in the night job today, test it, and let it run as usual.
- **B.** Let the job take the parts tonight but book no fees, and work the fees out later from one rule.
- **C.** Stop the night job, and start moving the whole system to a clean architecture on Monday.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** It's quick, and it would probably work. But somebody must change a job that nobody has touched in three years, under pressure. And the rule still has four homes, and it changes six times a year.

**B.** This is the best choice. Taking the part is urgent, because late parts hurt the student. Booking the fee isn't urgent. When you separate them, tonight becomes safe with one switch.

**C.** Without the job, 380 students don't get their second try, and their parts become later still. And "the whole system" would take months. Most of the system has no rule problem at all.

</details>

## 4 · Finding the cause

Which program wrote the wrong fee? And, more useful, why did everybody miss it?

### Step 1 · Ask the ledger who wrote what

Nisha groups the fees of June by the program that booked them.

```sql
SELECT booked_by,
       paid_on - due_on     AS days_late,
       count(*)             AS students,
       min(fee)             AS lowest_fee,
       max(fee)             AS highest_fee
FROM   payment_ledger
WHERE  due_on = DATE '2026-06-05' AND paid_on - due_on IN (4, 12)
GROUP  BY booked_by, paid_on - due_on
ORDER  BY booked_by, days_late;
```

The result makes the room quiet.

| booked_by | days_late | students | lowest_fee | highest_fee |
|---|---|---|---|---|
| counter_proc | 4 | 71 | 0 | 0 |
| counter_proc | 12 | 38 | 75 | 75 |
| loan_service | 4 | 322 | 0 | 0 |
| loan_service | 12 | 164 | 75 | 75 |
| nightly_agent | 4 | 840 | 100 | 100 |
| nightly_agent | 12 | 420 | 300 | 300 |

Two programs agree. The third follows the old rule: 4 × ₹25 and 12 × ₹25. All 840 + 420 = **1,260** auto-debit students are wrong.

### Step 2 · Search for the rule, not for its name

In May the team searched for "late fee". Shweta searches for the numbers instead.

```bash
$ grep -rniE --exclude="*test*" "late.?fee" db jobs service web | cut -d: -f1 | sort -u
service/fees.py
web/src/PayLate.tsx

$ grep -rnE --exclude="*test*" "\b(25|500|15|300)\b" db jobs service web |
    grep -iE "day|cap|max"
db/procs/p_late_chg.sql:18:   v_chg := LEAST(GREATEST(v_days - 7, 0) * 15, 300);
jobs/nightly_agent/rules.py:7:    return min(days * 25, 500)   # penalty
service/fees.py:41:    return min(max(days - 7, 0) * 15, 300)
web/src/PayLate.tsx:63:   Math.min(Math.max(days - 7, 0) * 15, 300)
```

- The same decision has **three names**: late fee, late charge and penalty.
- The first search finds two files. One developer remembered the procedure from the bank project. Nobody remembered the job.

### Step 3 · Ask why the tests were green

"Each of them has tests," says Shweta. "So I read what the tests believe."

```python
# jobs/nightly_agent/test_rules.py
def test_penalty():
    assert penalty(days=4) == 100
    assert penalty(days=12) == 300
    assert penalty(days=40) == 500
```

The test is green because the code does what the test says. The test says the old rule. **A test protects a copy, not the truth.** Four copies with four sets of tests give you four green lights and one wrong bill.

### Red herring: "It's an old version of the app"

Support had a reason to believe this. Of the 96 students who wrote, 68 had an old version of the app. That's 71%.

Manoj asks a boring question. "And how many of *all* our students have the old version?"

It's 70%. So the old version is just as common among the people who had no trouble.

There's a second hint. The app showed ₹0, and ₹0 was *right*. The old rule can't give a zero on day 4. Support had looked at the wrong photo.

### Step 4 · Count the homes of every rule

Is the fee a special case? Rohan lists the rules that Sarah can name from memory, and looks for all their copies.

| Rule | Screen | Service | SQL | Night job | Homes |
|---|---|---|---|---|---|
| Late fee | yes | yes | yes | yes | 4 |
| Who gets a payment holiday | yes | yes | no | yes | 3 |
| Order of paying: fee, interest, loan | no | yes | yes | no | 2 |
| Highest loan for a course | yes | yes | no | no | 2 |
| Which college is on the list | no | yes | no | no | 1 |

Four of the five rules have more than one home. The 23 working days have an explanation too. Writing the change took 4 days. The other 19 went into finding the places, testing each one, and three separate releases.

### The root cause

**The rules of the business lived in every layer, so nothing owned them.** Each layer knew a little about fees. No part of the code could say: "I am the late fee. Ask me."

- The team had a good list of *layers*: screen, service, database, job. It had no place called *Fees*.
- Copies were easy to make and invisible afterwards. Each had its own name, its own tests and its own release day.

A layered design doesn't tell you to do this. It just doesn't stop you.

## 5 · The better shape

First they repair what the students see. Only then do they touch the design.

### Phase A · Stop the pain

This is what they do on Thursday and Friday. Each action has a price, and they write it down.

| Action | Side effect |
|---|---|
| The night job takes the parts but books no fee, until the new design is live. One switch, done at 16:30 | The service must work out these fees later. The 380 students of tonight get their message two days late |
| Give back ₹1,78,500 to 1,260 students: 840 × ₹100 and 420 × ₹225. One of them already has her ₹100 | Two days of work for accounts, and a careful check of each name |
| One honest message: "We made a mistake. Here's your money. You don't need to do anything." | 40 more calls, mostly from people who think it's a trick |
| No change to any fee rule until the new design is live | A planned discount for early payers waits six weeks |

The father with the table answers with a corrected table.

### Phase B · Change the shape

Now the design. It takes three of the nine developers four weeks.

**1. Ask which inside each module needs.** Sunita draws two lines: how many rules a module has, and how often they change.

```mermaid
quadrantChart
  title Which inside for which module
  x-axis "Few rules" --> "Many rules"
  y-axis "Changes rarely" --> "Changes often"
  quadrant-1 "Protect the core"
  quadrant-2 "Vertical slices"
  quadrant-3 "Script or plain form"
  quadrant-4 "Core with good tests"
  "Fees and repayment": [0.85, 0.85]
  "Applications": [0.35, 0.8]
  "College list": [0.12, 0.15]
  "Statements": [0.3, 0.28]
  "Interest": [0.78, 0.25]
```

- **Fees, repayment and interest** get a hexagonal inside. Mistakes there cost money and trust.
- **Applications** have 31 different forms and steps, with little shared logic. Each becomes a slice.
- **The college list and the statements** stay as they are: a query and a page.

"So we don't use clean architecture everywhere?" asks Rohan. He sounds like a boy who must give back a bicycle.

"Where would it hurt you to have a wrong rule?" asks Sunita. "Put it there."

**2. Write the rule once, as plain code.** No database, no web, no clock. Even the old rule stays, because old loans still need it.

```python
# fees/core.py
from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class FeeRule:
    starts: date
    free_days: int
    per_day: int
    cap: int

    def fee(self, days_late: int) -> int:
        paid_days = max(days_late - self.free_days, 0)
        return min(paid_days * self.per_day, self.cap)


RULES = [
    FeeRule(date(2020, 1, 1), free_days=0, per_day=25, cap=500),
    FeeRule(date(2026, 6, 1), free_days=7, per_day=15, cap=300),
]


def late_fee(due: date, paid: date) -> int:
    rule = max((r for r in RULES if r.starts <= due), key=lambda r: r.starts)
    return rule.fee((paid - due).days)
```

- The rule is chosen by the **due date**, not by today's date. The four copies had two different answers to that.
- A new rule is one new line with a start date. It can go live weeks before it begins.

**3. Put ports around it.** The core says what it offers and what it needs.

```python
# fees/collect.py
from datetime import date
from typing import Protocol

from fees.core import late_fee


class Ledger(Protocol):                      # driven port: what the core needs
    def due_date(self, loan_id: str) -> date: ...
    def book_fee(self, loan_id: str, due: date, fee: int) -> None: ...


class CollectLateFee:                        # driving port: what the core offers
    def __init__(self, ledger: Ledger):
        self.ledger = ledger

    def quote(self, loan_id: str, paid: date) -> int:
        return late_fee(self.ledger.due_date(loan_id), paid)

    def charge(self, loan_id: str, paid: date) -> int:
        due = self.ledger.due_date(loan_id)
        fee = late_fee(due, paid)
        if fee > 0:
            self.ledger.book_fee(loan_id, due, fee)
        return fee
```

`quote` only answers, so the screen can never book a fee by accident. `charge` answers and writes. In real code, `book_fee` must also refuse the same loan and due date twice.

**4. Turn the four copies into adapters.** Each keeps its real job and loses its arithmetic.

- **The screen** calls `GET /loans/{id}/fee-quote` and shows the number.
- **The service** calls `charge` when a payment comes in.
- **The counter** gets a small web address in place of the SQL procedure.
- **The night job** imports the same `fees` package and calls `charge`. It moves into the main code base, with an owner.

**5. Test the rule with a pretend ledger.** The test plugs into the ports, like any other adapter.

```python
from datetime import date
from fees.collect import CollectLateFee


class PaperLedger:
    def __init__(self, due): self.due, self.booked = due, []
    def due_date(self, loan_id): return self.due
    def book_fee(self, loan_id, due, fee): self.booked.append((loan_id, fee))


def test_fee_cases():
    cases = [                                        # due, paid, fee
        (date(2026, 5, 5), date(2026, 5, 9), 100),   # old rule, 4 days
        (date(2026, 6, 5), date(2026, 6, 9), 0),     # new rule, 4 days
        (date(2026, 6, 5), date(2026, 6, 12), 0),    # day 7 is still free
        (date(2026, 6, 5), date(2026, 6, 13), 15),   # day 8 is the first paid day
        (date(2026, 6, 5), date(2026, 6, 17), 75),   # 12 days late
        (date(2026, 6, 5), date(2026, 8, 5), 300),   # never above the limit
    ]
    for due, paid, fee in cases:
        collect = CollectLateFee(PaperLedger(due))
        assert collect.quote("L-1", paid) == collect.charge("L-1", paid) == fee
```

Sarah isn't a developer, but she reads the cases and finds one that's missing: a student who pays *early*.

> **Wait, why this?** Why not keep the rule once in the *database*, as a procedure? Everybody calls the database anyway.
>
> It's a fair option, and sometimes the better one. Choose it when many programs in different languages share one database, and your team is strong in SQL. The price is slower tests, harder versions, and a rule that can't run without the database. Vidya Loans has one language and nine people who write it every day. So the rule moved to the code. The important word is *once*, not *where*.

### The design after

Here's the new inside. Compare it with the four copies from June.

```mermaid
flowchart TD
  screen["Screen"] --> api["Web address<br/>fee quote"]
  counter["Bank counter"] --> api
  pay["App payment"] --> api
  night["Night job"] --> uc
  api --> uc["Collect late fee<br/>quote and charge"]
  uc --> rule["Fee rule<br/>one home, start dates"]
  uc --> led["Ledger port"]
  led --> db[("Database")]
  forms["Applications<br/>31 slices"] --> db
  coll["College list<br/>plain form"] --> db
```

- One box holds the rule, and four doors lead to it. The college list goes straight to the database.
- It's still **one application**, with no new server.

### Did it work?

Three months later, Shweta goes back to the scenarios from the first day.

| Measure | Before | After |
|---|---|---|
| Homes of the late fee rule | 4 | 1 |
| Time to change a number in the rule | 23 working days | 3 working days |
| Students with a wrong late fee | 1,260 in June | 0 in July, August and September |
| Differences in the nightly check | Never checked | 0, except 3 in the first week |
| Time to run all fee cases | 14 minutes, with everything else | 0.4 seconds for 60 cases |

The 3 differences came from loans with a due date changed by hand. No copy had ever handled these.

Some things got worse.

- The fee on the screen now needs a call to the service. It appears after about 190 ms. Before, it took 40 ms.
- The Fees module has seven files. The old service had one.
- When the service is down, the bank counters can't ask for a fee. Before, the database alone was enough.

## 6 · Same shape, five other places

The question is always the same: where are the hard rules, and who may know them?

### Scenario 1 · Internal tool: the meeting rooms

A company of 35 people needs a page to book its four meeting rooms. There's one real rule: a room can't have two meetings at the same time. One developer has two days.

**Why the shape fits.** The right inside here is a **transaction script**: read the bookings, check the overlap, save. The rule belongs in the database as a constraint, because two people may press Book in the same second. No ports, no core, no slices. One file for each page, about 200 lines in all.

**What to watch.** Wishes grow. "Managers can move other people's meetings" is a rule. "Unless a customer is invited" is a second one. When you count five or six of these, pull them into one plain function with tests.

### Scenario 2 · Game: a carrom board on two machines

A small studio makes a carrom game (a board game with coins and a striker). It runs on phones, and a server checks each result so that nobody cheats. There are 40 rules about fouls, turns and points. In tests, phone and server disagreed in 1 match of 50.

**Why the shape fits.** It's Vidya Loans with a board. The same rule must give the same answer in two places. A core with no screen, no network and no clock can run on both sides.

**What you change.** The core must be **deterministic**: the same input always gives the same output. So time and chance come in through ports. The server sends one random starting number, and both sides use it.

**What to watch.** Decimal numbers. Two kinds of processors can round them differently, and then the coins stop in different places. Use whole numbers for positions. And keep the ports for big steps such as "play this shot", because a game asks its core 60 times a second.

### Scenario 3 · Public service: 46 kinds of certificates

A city office gives out 46 kinds of papers: birth, trade, water, dogs. Each has its own form, its own checks and its own fee. Seven developers change about five of them each month. In the old layered code, one new field touched six folders.

**Why the shape fits.** The 46 kinds share little. **Vertical slices** put everything about the dog licence in one folder. A new colleague can change it and can't break the birth certificate.

**What you change.** A few things are truly shared: who you are, payment, and the seal on the paper. These stay outside the slices, as small well-kept modules. The one hard rule, "who may get this paper", becomes a small core inside the slice that needs it.

**What to watch.** Copies. Two slices with similar code are fine. If the same *decision* appears in a third slice, give it one home.

### Scenario 4 · Embedded: the washing machine

A factory builds washing machines with 3 kinds of motors and 2 kinds of water valves. The program decides when to fill, turn and stop. Only two test machines exist for eleven engineers. They're always wet and busy.

**Why the shape fits.** The washing programme is the core. The motor, the valve and the door lock are adapters behind ports. On a laptop, a pretend valve fills in a millisecond, and a pretend clock jumps ahead. The team can test a two-hour wash in one second, without a towel.

**What you change.** Memory is small. Use ports that are decided when the program is built, not while it runs.

**What to watch.** A pretend valve is too polite. The real one sticks, drips and answers late. So keep a short list of tests that run on the real machine each night. And let the safety stop of the door live in the hardware, not only in your core.

### Scenario 5 · Start-up: eleven projects before the first customer

Two friends build a website for local news in their town. They've read three books. On day 20 they have eleven code projects, 38 interfaces and a mapping between four versions of "Article". They have no articles, and one field called "photo text" took them a day.

**Why it looks right.** The code is beautiful, and each part can be tested.

**Why it's wrong here.** A news page has almost no rules. It saves text and shows text. They pay for protection, and there's nothing inside to protect.

**The better choice.** Take a ready-made content system, or plain layers in one project. Put the effort into the first 20 articles. Watch for the first rule that somebody argues about, such as how to pay writers. Give *that part* a core of its own.

## 7 · A new page in the Atlas

**Thursday, 1 October, 16:00. Naksha House.**

Sarah is back with a flat parcel. She puts it on Sunita's table.

"The bank asked us for a new fee rule last week," she says. "It went live on the third day. Nobody stayed late."

"So," says Rohan, "what's the best inside for an application?" Then he answers himself, because he can't wait. "It depends."

He's already looking for a coin.

"Finish the sentence," says Sunita, "and keep your rupee."

"It depends on the rules. Many rules, and a mistake hurts: a core with ports. Many small features that share little: slices. It only saves and shows: a script, and go home early."

Sunita puts the lid back on the jar. It's the first time since spring. Then the team writes the new page.

> **The inside of one application.** Four ways to sort code: by layer, by core and edge, by feature, or not at all.
> *Fits:* choose for each module, never once for the whole system.
> *Costs:* a core costs files and patience. Layers cost discipline. Slices cost tidying.
> *Remember:* a rule needs one home and one name. Then it can have as many doors as you like.

"And the parcel?" asks Suresh.

Sarah opens it. It's a framed notice from the accounts room. The old words are gone. Now it says, in neat writing: *About the cat: please ask the notice in the hall.*

"Three of the four say this now," she says. "And the hall has the only rule. Once a day."

"And Interest?"

"She has lost a kilo. She isn't speaking to any of us."

Suresh hangs the notice next to the Atlas.

His phone rings. It's a man from Rajkot, and he's shouting, because there seems to be a party behind him. He sells shop software to grocers. His fourteen developers have voted. They want microservices, all of them, by Christmas. "But first," he says, "can you explain why a change in my credit book stops my till?"

**→ Next: [Chapter 4 · The house with inner walls](#atl-c04)**

## When to choose it, and when not

Use this table for one module at a time. "This shape" here means a protected core with ports.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| Rules | More than five or six, and people discuss them | One or two: transaction script |
| Cost of a mistake | Money, trust or law | A small annoyance: layers or a script |
| Ways in | Two or more, such as web, job and file | Only one screen: layers |
| Features | They share the same rules | They share little: vertical slices |
| Who changes it | The same people for years | A short project with an end date: script |

These are the first signs that you've outgrown your present inside.

- **Outgrown a script:** you copy the same `if` for the third time. Next step: one plain function.
- **Outgrown layers:** one rule change touches three folders. Next step: slices for the simple features, a core for the hard ones.
- **Outgrown one core:** two groups of people argue about what a word means. Next step: separate modules, which is [Chapter 4](#atl-c04).
- **Too much shape:** most of your ports have one adapter and pass data through. Next step: delete them. That's allowed.

## Use it in your own project

This small plan fits into one Monday and doesn't need permission.

- [ ] Write down the five rules that your product owner can name from memory.
- [ ] For each rule, search for its *numbers*, not its name. Count the homes.
- [ ] Look in the forgotten places: stored procedures, night jobs, reports, spreadsheets.
- [ ] Pick the rule with the most homes. Write its cases as a table, and run all copies against it.
- [ ] Show the differences to the product owner. Then choose one home, and let the other copies ask.

Copy this ADR (a short note about one decision) and change the words. More forms are in [ADRs and RFCs](#ea-adr-rfc).

```markdown
# ADR 012: The late fee has one home, behind ports

Status: accepted, 22 June 2026
Decided by: the loans team, with the product head

## Context
The late fee rule was in 4 places. One was missed in the change of 1 June.
1,260 students got a wrong fee. A change takes 23 working days.
The rule changes about 6 times a year.

## Decision
The module Fees holds the rule as plain code, with start dates.
Screen, service, counter and night job ask it. They never calculate.
Only Fees, Repayment and Interest get this design. Other modules stay simple.

## Consequences
Good: one place to change, all cases tested in under a second.
Bad: the screen needs a call for the fee. More files in Fees.
Bad: the bank counter depends on our service, not only on the database.

## When we look again
If the fee rule doesn't change for a year, or a second product needs other fees.
```

This is the check that guards the shape. It reads the files of the core and fails if one of them knows the outside world.

```python
# test_walls.py
import ast
from pathlib import Path

ALLOWED = {"dataclasses", "datetime", "decimal", "enum", "typing", "fees"}


def imports_of(file: Path) -> set:
    names = set()
    for node in ast.walk(ast.parse(file.read_text())):
        if isinstance(node, ast.Import):
            names |= {a.name.split(".")[0] for a in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module:
            names.add(node.module.split(".")[0])
    return names


def test_the_core_knows_nobody():
    files = list(Path("fees").rglob("*.py"))
    assert files, "No files found. This test would be green for nothing."
    for file in files:
        extra = imports_of(file) - ALLOWED
        assert not extra, f"{file} imports {extra}. The core must not know them."
```

- It's a list of what's *allowed*. Adapters live in another folder.
- It checks imports only. A core that calls `date.today()` still passes, so look for that in the review.
- It can't find a copied rule. For that, keep the nightly check that compares the ledger with the core.

These tools help. The plain option is often enough, and you should check the current docs for details.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Guard the direction of imports | Run the test in Azure Pipelines | import-linter (Python), ArchUnit (Java), NetArchTest (.NET) | The short test above |
| Run the app and the night job | App Service or Container Apps, and a scheduled job | Containers and a cron job | One server and its timer |
| Change numbers without a release | Azure App Configuration | A settings file in Git | A table with start dates |

## What the story left out: when the business wants to edit the rules

The story stops with the fee rule as code, in one home. One question is left open. What if the business changes numbers and conditions so often that a release is too slow?

Then you can keep the rules as **data**: rows that the program reads, and doesn't contain. A **decision table** is the simplest form. Each row says "if these things are true, the answer is this". A **rules engine** is a ready program that reads such rows, or richer rules, and works out the answer.

Think of the price board in a sweet shop. The owner changes a line on the board, and nobody rebuilds the shop.

This is how it works at Vidya Loans:

1. The `fees` module stays the only home of the rule.
2. The numbers move from the code into a table with start dates.
3. Sarah, or somebody she names, proposes a new row.
4. The test cases run against the new table before it goes live.
5. A second person approves it, and the old version is kept.

The table shows an example. The two loan types are only for illustration.

| Starts | Loan type | Free days | Per day | Most |
|---|---|---|---|---|
| 1 June 2026 | Study | 7 | ₹15 | ₹300 |
| 1 June 2026 | Laptop | 3 | ₹20 | ₹300 |

The rule for reading it is simple: exactly one row must match. No match is an error, and two matches are an error too. The DMN standard (Decision Model and Notation) calls this a **unique** table.

This short check finds both errors. Run it for every loan type before a new table is accepted.

```python
def pick(rows, loan_type, due):
    live = [r for r in rows if r["loan_type"] == loan_type and r["starts"] <= due]
    if not live:
        raise ValueError(f"no rule for {loan_type} on {due}")
    newest = max(r["starts"] for r in live)
    match = [r for r in live if r["starts"] == newest]
    if len(match) != 1:
        raise ValueError(f"{len(match)} rules match {loan_type} on {due}")
    return match[0]
```

Choose the lightest tool that works:

| Your case | Choose |
|---|---|
| Rules change a few times a year, and developers change them | Plain code, as in this chapter |
| Only numbers change, the shape stays | A table with start dates |
| Many combinations, and experts must read them | A decision table, perhaps in DMN |
| Hundreds of rules that must be managed by themselves | Perhaps a rules engine, after a trial |

A change in a table is still a release. It can give 1,260 students a wrong fee as fast as code can. So give it tests, a history, an owner and a way back.

The common mistake is to buy an engine so that "business people can write the rules". Martin Fowler warns that this rarely works out. Rules that trigger other rules are also very hard to follow and to debug. Keep the rules few, don't let them chain, and keep the engine inside one module.

## In plain English

It's Diwali at your grandmother's house. She makes the best lentil soup in the family. Four people have written down her recipe: your mother, your uncle, your cousin in Pune, and the cook next door.

One spring, the doctor says: less salt. Grandmother tells your mother, your uncle and your cousin. Nobody thinks about the cook next door, because he calls it "yellow soup".

For months he makes it with care, exactly as his paper says. It's always right. It's always too salty.

Now there's one paper, on grandmother's fridge. If you want to cook the soup, you phone her and ask. You can use any kitchen and any pot. The pots are the adapters. The paper on the fridge is the core.

**Where this example doesn't fit.** Your cousin can cook without a phone. A program that always asks needs an answer, so plan for the day when nobody answers. And your rule needs a start date, because old loans still follow the old paper.

## How to use this in an interview

A common question is: "How do you structure the code of an application?" These points show that you choose.

- "I choose for each module. My two questions are how hard the rules are, and how often they change."
- "Hexagonal, onion and clean share one idea: dependencies point to the rules. I don't argue about the names."
- "A rule has one home and many doors. I've seen the same fee written in four places, and the tests of all four were green."
- "For simple data entry I use a script or plain layers. Extra ports cost time in every change."
- "I guard the design with a test in the build."

This table shows how an answer sounds from the other side of the table.

| Red flag | Strong answer |
|---|---|
| "I always use clean architecture" | "For the pricing module yes, for the address list no, and here's why" |
| "The layers are web, logic and data" and nothing more | "Layers sort by technical job. I check that one rule doesn't spread over all of them" |
| "Don't repeat yourself, so I merge similar code" | "I merge the same *decision*. Two pieces of code that only look alike may stay apart" |

**A follow-up question:** "Validation is needed on the screen *and* on the server. Isn't that a rule in two places?"

**A good answer:** "The screen may check the form, as help for the user. The server must check everything, because nobody can trust a browser. For a real business decision, the screen asks the server. If I need it offline, I share the same code, and a test compares both sides."

## Check your understanding

Three of these are "which shape" questions. Answer aloud before you open the box.

1. All four copies of the fee had green tests. How could a wrong fee still reach 1,260 students?

<details><summary>Answer</summary>

Each test compared a copy with what its author believed. The night job's test still held the old rule. No test compared the copies with each other. One home, or one shared table of cases, repairs that.

</details>

2. **Which shape would you pick, and why?** A tool for a museum lists 12,000 objects. Staff add, change and find them. Two rules exist.

<details><summary>Answer</summary>

A transaction script, or plain layers from a common framework. It's data entry and search. A core with ports would hold two rules and pass everything else through.

</details>

3. What's the difference between a driving and a driven adapter? Give one example of each from Vidya Loans.

<details><summary>Answer</summary>

A driving adapter starts an action in the core: the night job, the web address, a test. A driven adapter is called by the core when it needs something: the database behind the ledger port.

</details>

4. **Which shape would you pick, and why?** An insurance company calculates prices from 140 rules. The website, a phone app and 200 partners all ask for prices. The rules change each month.

<details><summary>Answer</summary>

A hexagonal or clean inside for pricing. There are many rules, frequent changes, several ways in, and mistakes cost money. Give each rule a start date, and let experts read the cases.

</details>

5. Why does `late_fee` choose the rule by the due date and not by today's date?

<details><summary>Answer</summary>

A part due in May was agreed under the old rule. If you use today's date, a change on 1 June silently changes the fee of older parts. It's a business question, though, and your business may decide differently.

</details>

6. **Which shape would you pick, and why?** A hospital's admin site has 60 separate features. They share a login and little else. Five developers release each day.

<details><summary>Answer</summary>

Vertical slices. The features differ, so sorting by feature keeps each change in one folder. Shared things such as login stay outside. If one feature has hard rules, for example who may see a file, give that slice its own small core.

</details>

7. Your colleague wants an interface for every class, "so that it's testable". What do you say?

<details><summary>Answer</summary>

A port is useful at the edge: database, network, clock, chance. Between two plain pieces of your own logic, it only adds a file. You can test plain code directly.

</details>

8. After the change, the bank counters stop working when the service is down. How could you reduce that risk without a second copy of the rule?

<details><summary>Answer</summary>

Run two instances of the service. Or let the counter take the part at once, and book the fee later from the one rule, as the team did on that Thursday night.

</details>

## Key takeaways

- **A business rule needs one home and one name.** It can have many doors.
- Search for the *numbers* of a rule, not for its name. Copies often use another word.
- A green test protects what its author believed. It can guard an old rule for years.
- Layers, a protected core, slices and scripts are all good. **Choose for each module**, by how many rules it has and how often they change.
- Hexagonal, onion and clean share one idea: dependencies point to the rules.
- A core with ports costs files and patience. Spend them only where a mistake hurts.
- When something goes wrong, separate the urgent part from the part that can wait.

## What next?

The next chapter leaves the single module and looks at the whole house: [Chapter 4 · The house with inner walls](#atl-c04). There, the parts have names, but no walls.

If you want to go deeper, start here:

- [Hexagonal architecture in C#, with all the code](#dp-layered-hexagonal-clean/h-pattern-hexagonal-architecture-ports-and-adapters)
- [How real architectures combine patterns](#dp-selection-matrix/h-how-real-architectures-combine-patterns)
- [How to write a decision that people read later](#ea-adr-rfc/h-an-adr-is-a-ship-s-log-not-a-law-book)

Two questions for your team at the next coffee:

1. Which rule of ours has the most homes, and who'd notice if one of them were wrong?
2. Which of our modules has more architecture than rules?

The map of all shapes is on the [Atlas overview](#atl-story).

## Sources

- Alistair Cockburn, Hexagonal architecture: https://alistair.cockburn.us/hexagonal-architecture/
- Jeffrey Palermo, The onion architecture, part 1 (2008): https://jeffreypalermo.com/2008/07/the-onion-architecture-part-1/
- Robert C. Martin, The clean architecture (2012): https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html
- Jimmy Bogard, Vertical slice architecture: https://www.jimmybogard.com/vertical-slice-architecture/
- Martin Fowler, Presentation domain data layering: https://martinfowler.com/bliki/PresentationDomainDataLayering.html
- Martin Fowler, Transaction script: https://martinfowler.com/eaaCatalog/transactionScript.html
- Fitness functions for architecture (InfoQ): https://www.infoq.com/articles/fitness-functions-architecture/
- import-linter: https://github.com/seddonym/import-linter
- ArchUnit: https://www.archunit.org/
- NetArchTest: https://github.com/BenMorris/NetArchTest
- Object Management Group, Decision Model and Notation: https://www.omg.org/spec/DMN
- Martin Fowler, Rules engine: https://martinfowler.com/bliki/RulesEngine.html
