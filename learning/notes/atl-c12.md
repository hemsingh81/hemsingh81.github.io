---
title: Gramin Sahakari Bank · Ch 12 · Eighty systems, one Friday
track: The Architecture Atlas
date: 2026-12-23
summary: One field gets a better name on Thursday night. On Friday morning, 186,000 salaries don't arrive. How can one small word stop a bank?
guess: A
decide: B
---

A bank has eighty systems, and they all talk to each other. Nobody can say exactly how. This chapter teaches the shape that sits *between* systems: the integration layer, with its doors, contracts and translators.

## Learning objectives

After reading this page, you'll be able to:

- Compare point-to-point links, a hub, an ESB, an iPaaS, API-led layers, events and files, and say what each one costs.
- Choose the right door for a piece of data: ask, tell or carry.
- Put a translator in front of an old system, so its private words stay inside.
- Decide how big a shared data model should be, and where it should stop.
- Give each system its own identity, and prove later who read what.

## In short

Here's the whole chapter in plain words. **Integration** means that systems made by different teams exchange data and work.

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

A cooperative bank has 80 systems and 312 direct links between them. On a Thursday night, the customer system gets a longer name field with a new name. All its tests are green. On Friday, 23 other systems break, and 186,000 salaries arrive six hours late.

The mainframe wasn't slow, and the team wasn't careless. **23 systems were reading the inside of the customer system, and nobody had them on a list.**

The team first gives the old readers their old shape back. Then it builds a thin integration layer. Each piece of data gets one owner, one contract and three doors: ask, tell and carry. A translator stands in front of the mainframe. Every system shows its own identity.

Nine months later, the same kind of change breaks nothing. But the bank now has a hub to look after, day and night.

This card sums up the shape. The seven marks are the team's own judgement for a normal case, from 1 (weak) to 5 (strong).

| Card | Integration hub |
|---|---|
| What it is | A thin layer between systems, with contracts, translators and one place to see the traffic |
| Best for | Many systems of different ages and owners that share a few important things |
| Avoid it when | One team owns all the parts, or there are only a handful of links |
| Team it suits | A small platform team, plus one owner in each system team |
| Where it runs | Next to the systems: own data centre, cloud, or both |
| Hard part | Keeping business rules out of the hub, and names agreed |
| First sign you've outgrown it | Every small change waits for the hub team |
| Simple to build | 2 of 5 |
| Easy to change | 3 of 5 |
| Easy to test | 2 of 5 |
| Grows with load | 3 of 5 |
| Stays up | 3 of 5 |
| Fast for the user | 2 of 5 |
| Low cost | 3 of 5 |

> **Related tracks:** [Strangler fig and translators](#dp-strangler-acl) · [Message contracts](#messaging-schemas) · [Zero trust](#sec-zero-trust) · [Azure integration services](#azs-integration)

## Words you need

These words come back in every talk about connecting systems.

| Word | Simple meaning |
|---|---|
| Point-to-point | Two systems are linked directly, without anything in between |
| Hub | One place in the middle that receives, changes and passes on messages |
| ESB | Enterprise service bus: a central hub product that also holds rules and steps |
| iPaaS | Integration platform as a service: a hub that a cloud provider runs for you |
| Contract | A promise about the shape and meaning of data that others may use |
| Canonical model | One shared shape for a thing, such as a customer, between all systems |
| Anti-corruption layer (ACL) | A translator at the border, so another system's words don't enter yours |
| System of record | The one system whose value counts when two systems disagree |
| Mainframe | A large, old and very reliable computer that often holds a bank's accounts |
| Fixed-width file | A text file where each field has a fixed position, such as characters 51 to 64 |
| Audit trail | A record of who did what, when and why, that nobody can change quietly |
| Zero trust | No system is trusted because of where it stands; each call must prove itself |

## 1 · The client at the door

**Tuesday, 10:15. The main branch of Gramin Sahakari Bank, Dharwad.**

*Sahakari* means cooperative: the customers own the bank. Most are farmers, teachers and nurses. The head office is upstairs, so the team walks through the hall.

Rohan stops at counter 4 to sign the visitors' book. A pen lies there, tied to the counter with a string. That's normal in a bank. He pulls it.

Six other pens move.

Over the years, somebody tied pen after pen to the same nail. The strings have made one large knot. An old man at the next counter was just signing. Now his signature has a long tail.

"Sorry!" says Rohan, and lets go. All seven pens jump back.

"Don't worry," says the old man kindly. "It does that. We write one at a time here."

David, the CIO, has watched this from the stairs. He looks tired. "We ordered a new counter," he says. "But we can't take the old one away. Nobody knows which pen belongs to whom."

Upstairs, he shows them a drawing of the bank's systems. It's as big as a bed sheet. It has lines in four colours.

"Is this complete?" asks Nisha.

"It was complete in the year when the green pen was empty," he says.

These are the numbers of the bank.

| Metric | Value |
|---|---|
| Customers and branches | 3.4 million, in 620 branches |
| Systems | 80, from a 1994 mainframe to a two-year-old mobile app |
| Direct links that the team finds in two days | **312** |
| of these: nightly files | 148 |
| of these: reading another system's database | 96 |
| of these: web calls | 41 |
| of these: queue messages | 27 |
| Links on the drawing | 248 |
| Salaries on the last Friday of the month | 186,000, promised by 08:00 |
| Upkeep (repair and care) of one link, Manoj's estimate | 4 working days a year |

Manoj writes his number on every line of the drawing. "312 links times 4 days is 1,248 days," he says. "That's more than five people, all year. They only keep the strings from breaking."

"We need a hub," says Rohan. It's Tuesday, but he has been in love since Monday. "An enterprise service bus. Everything goes through the middle!"

"And who wakes up when the middle breaks?" asks Suresh.

Sunita takes out her carpenter's pencil. "David, what do you want to be able to do in a year, that you can't do today?"

He doesn't have to think. "Change something small," he says. "Without being afraid."

So Shweta turns that wish into sentences that can be tested.

| When... | the system must... | measured by... |
|---|---|---|
| a team changes the inside of its own system on a normal night | keep every other system working | 0 other systems broken by the change |
| a customer changes her address at a branch | show it in all systems that need it | 99% within 5 minutes |
| the integration layer stops for 30 minutes | lose no message, and catch up alone | 0 lost, all delivered within 1 hour |
| an auditor asks who read one customer's data | answer from records | a full list within 1 working day |

"One more thing," says David at the door. "On Thursday night we make the name field longer. 40 letters are too short for many names. It's a small change. We've prepared it for five months."

Sunita looks at him. "Which systems read that field?"

"Eight," he says. "We've tested all eight."

Nisha writes *who reads you?* on a paper tag. She sticks it on the drawing, next to the customer system.

**Your guess.** On Friday morning, 23 other systems stop working. What's the real cause?

- **A.** Many systems know the inside of the customer system, and nobody has the full list.
- **B.** The old mainframe is too weak for salary day, so the systems around it fail.
- **C.** The project team worked too fast, and it didn't test the new name field enough.

## 2 · The shape, drawn slowly

First, look at the numbers behind the knot. If 80 systems could all talk to each other directly, there'd be up to 80 × 79 ÷ 2 = 3,160 links. With one place in the middle, each system needs one connection: 80.

This drawing shows the parts of an integration layer, for four of the bank's systems.

```mermaid
flowchart TD
  core["Mainframe core<br/>accounts since 1994"]
  cust["Customer system"]
  acl["Translator<br/>anti-corruption layer"]
  subgraph layer["Integration layer"]
    ask["Ask door<br/>API gateway"]
    tell["Tell door<br/>event broker"]
    carry["Carry door<br/>managed files"]
    book["Book of contracts<br/>and audit trail"]
  end
  app["Mobile app"]
  sal["Salary system"]
  core --> acl
  acl --> ask
  acl --> tell
  cust --> ask
  cust --> tell
  cust --> carry
  ask --> app
  tell --> app
  carry --> sal
  ask -.-> book
  tell -.-> book
  carry -.-> book
```

Each part has one job.

- **The system of record** owns its data. Only it may change the data, and only it decides how the data looks inside.
- **The translator** turns private codes into clear words. If the core says `A`, the outside sees `active`.
- **The ask door** gives an answer now. A program calls an address and waits.
- **The tell door** sends out news. The sender says "this customer changed" and doesn't wait for anybody.
- **The carry door** moves a big pile at once, such as 186,000 salary lines.
- **The book** says who may use which contract, and keeps a trace of each use.

Which door is right? Two questions decide most cases. Do you need the answer now? And how many receivers are there?

```mermaid
quadrantChart
  title Which door for which need
  x-axis Can wait --> Needs it now
  y-axis One receiver --> Many receivers
  quadrant-1 Ask, from a fast copy
  quadrant-2 Tell with an event
  quadrant-3 Carry a file
  quadrant-4 Ask with a call
  "Balance at an ATM": [0.88, 0.20]
  "Block a stolen card": [0.80, 0.85]
  "New address": [0.30, 0.80]
  "Salary list": [0.18, 0.15]
  "Year-end report": [0.10, 0.35]
```

- For a large pile once a day, a checked file is often the best door.
- Some needs use two doors. A stolen card is told to everybody, and the cash machine also asks.

### One request, step by step

A nurse changes her name after her wedding. This is how the news travels.

```mermaid
sequenceDiagram
  participant B as Branch screen
  participant C as Customer system
  participant T as Tell door
  participant S as SMS system
  participant K as Card system
  B->>C: Change name, with proof
  C->>C: Save name and outgoing event together
  C-->>B: Done
  C->>T: customer.changed.v1
  T->>S: Deliver
  T->>K: Deliver
  K--xT: Card system is down
  T->>K: Try again later
  K-->>T: Received
```

- The customer system saves the change and the event in one transaction. This is called an [outbox](#messaging-outbox), and it means that no news gets lost in between.
- The branch doesn't wait for the card system.
- The event can arrive twice. So each receiver remembers the event's number, and does nothing the second time.

### Its rules

Break one of these rules, and you have a knot again, only in the middle.

1. **Nobody reads another system's inside.** No tables, no private files, no screens.
2. **Every contract has an owner and a version.** The owner is the team of the system of record, not the hub team.
3. **The hub carries, checks and translates.** It doesn't decide. A rule such as "who gets a loan" lives in the loan system.
4. **Each caller has its own identity.** No shared passwords, and no "it comes from our own network, so it's fine".
5. **Everything in the middle can be repeated.** A second delivery must not pay a salary twice.

### Its family

These relatives all connect systems. The big difference is where the knowledge sits, and who runs the middle.

| Relative | How it works | Choose it when | The price |
|---|---|---|---|
| Point-to-point | Each pair has its own link | There are few systems, or one team owns both ends | Links grow fast; ten systems can already have 45 |
| Hub-and-spoke | One middle place routes and translates | Many systems need the same data in different shapes | The hub must never sleep |
| ESB | A hub product that also holds steps and rules | You have many old protocols, and skilled people for it | Rules move into the middle, and changes queue up |
| iPaaS | A rented hub with ready connectors | You mostly connect bought cloud products | Cost grows with use; the logic lives in someone's tool |
| API-led layers | System, process and experience APIs | Many channels use the same old systems | Up to three hops, three owners, three releases |
| Event backbone | Systems publish news, others listen | Many receivers, no hurry | Harder to follow; see [chapter 8](#atl-c08) |
| Managed files | A pile moves, with checks and a receipt | Large amounts at fixed times | Data is hours old |

Two helpers belong to the family too.

- **The canonical model** is one shared shape between systems. The book *Enterprise Integration Patterns* counts it nicely: six systems that all talk need 30 translators, but only 12 with a shared shape.
- **The anti-corruption layer** protects one border. It's small, it belongs to one team, and it's nearly always worth it.

"So an ESB is bad?" asks Rohan.

"No," says Nisha. "A bus is fine. A bus that thinks is the problem. When the rules for a loan sit in the pipe, no one can find them."

## 3 · The day it went wrong

The change was small, useful and well prepared. That's what makes this Friday interesting.

### Why it looked right

The bank had kept names in 40 characters. Many names are longer, so the letters on cards were cut. Customers complained every week.

The project did everything that a careful project does.

- It gave the field a clear new name: `cust_full_name`, with 60 characters, in place of `cust_name`.
- It took the eight reading systems from the official list. It changed and tested all eight.
- It wrote 640 tests for the customer system. All were green.
- It chose Thursday night, because Friday morning is quiet. Only salaries run then, and they don't change names.

The 312 links looked right too, once. "Just read our table," a friendly colleague said in 2009. It took three days, and it worked for years.

### What happened

The trouble began with a file that looked perfectly fine.

| Time | Event |
|---|---|
| Thursday 22:00 | The customer system goes live with `cust_full_name` |
| 22:40 | 640 of 640 tests are green |
| Friday 05:30 | The nightly customer file is written, now with 60 characters for the name |
| 05:52 | The mainframe finishes its night work |
| 06:10 | The salary system rejects the customer file. 186,000 salaries wait |
| 06:20 | Mainframe load is at 91% |
| 08:00 | Salaries should be in the accounts |
| 09:00 | Branches open. The mobile app, the loan desk and the SMS system show errors |
| 10:05 | The branch help line counts 23 broken systems |
| 10:20 | War room |

At the main branch, people wait for their pay. Nobody shouts. The branch orders tea for ninety people. A teacher starts to explain fractions to a child, and soon half of the queue is listening.

### The war room

Naksha House joins by phone and chat. The tea at Naksha House is getting cold too.

```plaintext
#salary-friday                                        Friday

hegde            10:20  23 systems down. we changed ONE field
branch-help      10:21  90 people here. very polite. it's terrible
rohan            10:22  is it the mainframe? 91% load at 06:20
core-team        10:23  it finished at 05:52. it's always fine
manoj            10:24  who are the 23? your list has 8 readers
hegde            10:25  the 8 on the list all work
nisha            10:26  so 23 others read that field. who told them they could?
core-team        10:27  the SMS system reads the table since 2009, I think
suresh           10:28  who can repair 23 systems today?
hegde            10:29  for six of them, the supplier must come. one retired
shweta           10:31  salary rejected the file. good. it could have paid wrongly
hegde            10:33  can we go back to last night?
branch-help      10:34  branches have entered 2,900 changes since nine o'clock
sunita           10:36  what do the 23 need from us? not what do we want. what do they need
nisha            10:37  the old name, 40 letters, in the old place
sunita           10:38  then there are three ways. let's say them aloud
```

### You decide

It's 10:38. 186,000 people wait for their pay. What do you do first?

- **A.** Repair all 23 systems today, so that every one of them uses the new field.
- **B.** Give the 23 their old shape back next to the new one: old field, old file.
- **C.** Restore the customer system from the copy of Thursday evening.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is the clean way, and it takes weeks. Six systems need their supplier, and people still have no salary.

**B.** This is the best choice. The eight prepared systems keep working, and the other 23 find what they expect. One extra column takes minutes, and the old file about an hour. It buys time for a calm repair.

**C.** It sounds safe, and it would bring the salaries back. But the copy is from Thursday. The 2,900 changes from this morning would be lost, or typed again. And in the next attempt, the same 23 systems would break again.

</details>

## 4 · Finding the cause

The old shape comes back before lunch. Then the team asks the more useful question: why did nobody know?

### Step 1 · Sort the broken systems by their error

Suresh collects the first error from all 23 systems. There are only two kinds.

```plaintext
sms-system      ERROR  Invalid column name 'cust_name'.
mobile-app      ERROR  Invalid column name 'cust_name'.
loan-desk       ERROR  Invalid column name 'cust_name'.
...                                          (14 systems like this)

salary-system   ERROR  line 1: account number is empty. File rejected.
card-letters    WARN   186 letters printed, account number missing
...                                          (9 systems like this)
```

- 14 systems read the table directly. They asked for a column that doesn't exist any more.
- 9 systems read the nightly file. The file was there, but they misread it.

### Step 2 · Read the file like the salary system does

The second kind is stranger. Nobody touched the account number, so why is it empty? Nisha writes the smallest program that reads one line.

```python
OLD = {"cust_no": (0, 10), "name": (10, 50), "account": (50, 64), "branch": (64, 68)}

def read_line(line: str) -> dict:
    return {field: line[a:b].strip() for field, (a, b) in OLD.items()}

thursday = f"{'0000482177':<10}{'TEST CUSTOMER':<40}{'50200013377104':<14}{'0212':<4}"
friday   = f"{'0000482177':<10}{'TEST CUSTOMER':<60}{'50200013377104':<14}{'0212':<4}"

print(read_line(thursday))
print(read_line(friday))
```

This is what it prints:

```plaintext
{'cust_no': '0000482177', 'name': 'TEST CUSTOMER', 'account': '50200013377104', 'branch': '0212'}
{'cust_no': '0000482177', 'name': 'TEST CUSTOMER', 'account': '', 'branch': ''}
```

- The name grew by 20 characters. So everything after it moved 20 places to the right.
- The reader still looks for the account at places 51 to 64. It finds spaces.
- The name itself looks perfect.

"The salary system never uses the name," says Nisha. "It broke because of a field that it doesn't even need."

### Step 3 · Ask the database who comes to visit

The official list has eight readers. A database knows better. This table is filled once a minute from the database's own list of sessions.

```sql
SELECT program_name, COUNT(DISTINCT CAST(seen_at AS date)) AS days_seen
FROM   ops.session_log
WHERE  database_name = 'customer'
  AND  program_name <> 'customer-app'
  AND  seen_at >= DATEADD(day, -35, SYSDATETIME())
GROUP  BY program_name
ORDER  BY days_seen DESC;
```

Together with the log of the file server, it gives this count.

| Readers of the customer system | Table | File | Total |
|---|---|---|---|
| On the official list, prepared | 5 | 3 | 8 |
| **Not on any list, broken** | **14** | **9** | **23** |
| All | 19 | 12 | **31** |

35 days matter here. Three readers come only once a month. A log of one week would have missed them.

The list still has two weak points. A look once a minute can miss a short visit, and a program can use a wrong name. So the team also switches on the database's own audit.

### Step 4 · Follow one name through the bank

Nisha takes one customer and looks for her name in five systems. She sticks a paper tag on each screen.

| System | What it stores | Who may change it? |
|---|---|---|
| Customer system | Full name, new | A clerk with proof |
| Mainframe core | First 40 letters, capitals | The core team, by hand |
| Card system | 26 letters | A clerk, without proof |
| Loan desk | Name before the wedding | Anybody at the desk |
| Tax report | A copy from last April | Nobody knows |

Five copies, three spellings, and no owner. "Which one is true?" she asks.

"All of them," says the loan desk. "On different days."

### Red herring: "The mainframe can't carry salary day any more"

This was the first idea, and it's tempting. The machine is from 1994. At 06:20 its load was 91%. The salaries stopped at 06:10. Two weeks ago, a consultant wrote "the core is a risk" on page one.

So Manoj puts six salary Fridays next to each other. The load at 06:20 was 90%, 92%, 91%, 91%, 90% and 91%. Those other five Fridays were fine. The core had also finished its own night work at 05:52, before the first error.

**Ruled out.** The oldest system in the bank was the only one that did everything right that day. Its load is worth a plan, but it isn't the cause.

### Red herring: "They didn't test enough"

There were 640 green tests, and then 23 broken systems. So more tests would have helped?

All 640 tested the customer system and its eight known readers. You can't write a test for a reader that you don't know about.

**Ruled out.** The tests weren't too few. They were pointed at the wrong side of the wall.

### The root cause

**Hundreds of direct links, and each one knows the inside of another system.** A table name, a column name, the position of a letter in a file: 23 systems depended on details that the customer team believed were private.

Three things came together:

1. **There was no border.** The inside of the customer system was also its outside, so no change was ever small.
2. **There was no list.** The bank had an official list of 8 readers, and 31 real ones.
3. **Nobody owned the promise.** Each link was made between two friendly colleagues. When they moved on, only the string stayed.

It's counter 4. Seven pens on one nail, and nobody knows whose string is whose. So when one person writes, six others move.

## 5 · The better shape

Phase A brings the salaries. Phase B gives the bank a border between inside and outside, one important thing at a time.

### Phase A · Stop the pain

These steps ran on Friday, between 10:38 and 14:30.

| Action | Side effect |
|---|---|
| 11:05: add the old column again, calculated from the new one. 14 systems work | Two names for one thing. Somebody must remove it one day |
| 12:10: write the nightly file twice, in the old layout and in the new one | The night job is longer, and names in the old file are cut at 40 letters |
| 12:30: start the salary run by hand. All 186,000 are paid by 14:05 | Salaries are six hours late. The bank writes to each employer |
| 14:30: freeze new direct links, for all teams | Three projects must wait, and they aren't happy |

The first step was one line of SQL. The column takes no space, because the database works it out when somebody reads it.

```sql
ALTER TABLE dbo.customer ADD cust_name AS LEFT(cust_full_name, 40);
```

"One line," says David. "Five months, 640 tests, and then one line."

"The line isn't clever," says Sunita. "It's polite. It lets the guests keep their old chairs until the new ones are ready."

### Phase B · Change the shape

This takes nine months. The team doesn't move all 312 links. It starts with the customer, because every system needs one.

**1. Make the invisible list visible.**

A machine writes the list every night from database and network logs. Each link gets an owner on both sides, or a date when it ends.

**2. One owner and one contract for each shared thing.**

The customer team now publishes a contract. It's a small file, and everybody can read it.

```yaml
# contracts/customer.v1.yaml        owner: customer team
name: customer.v1
meaning: one person or company that has, or had, an account with us
fields:
  customer_id: {type: text, meaning: "never changes, never used again"}
  full_name:   {type: text, max: 120, meaning: "as on the proof of identity"}
  account_numbers: {type: list of text}
  status:      {type: text, one_of: [active, dormant, closed], meaning: "dormant = not used for a long time"}
  since:       {type: date}
promises:
  fresh_within: 5 minutes
  new_optional_fields: can come at any time, readers must ignore them
  breaking_change: new version, and v1 stays for 12 months
doors: [ask, tell, carry]
```

- `max: 120` is a promise to others. Inside, the field has 60 characters today, and that's nobody's business.
- "Readers must ignore new fields" keeps small changes cheap. This is the [tolerant reader](#messaging-schemas/h-the-tolerant-reader).

**3. Three doors for the 31 readers.**

Nisha asks each reader one question: "What do you do with it?" The answers decide the door.

| Door | Readers | Example |
|---|---|---|
| Ask | 12 | The loan desk opens one customer |
| Tell | 13 | The SMS system keeps its own small copy of names |
| Carry | 6 | The salary system checks 186,000 lines once |

The salary system asked for the whole customer. It really needed an account number and a status. Its new file has two fields, and no name at all.

**4. A translator in front of the mainframe.**

The core stays. It's correct, fast and paid for. But its private codes stop at the translator. The core owns the accounts, so the translator speaks a second contract, `account.v1`.

```python
from datetime import datetime

STATUS = {"A": "active", "D": "dormant", "X": "closed"}      # the core's private codes

class ContractError(ValueError):
    pass

def account_from_core(rec: dict) -> dict:
    """Core record in, contract account.v1 out. Only this file knows the core's words."""
    code = rec["ACCT-STAT-CD"].strip()
    if code not in STATUS:
        raise ContractError(f"unknown status {code!r}, customer {rec['CUST-NO']}")
    return {
        "contract": "account.v1",
        "account_number": rec["ACCT-NO"].strip(),
        "customer_id": rec["CUST-NO"].strip(),
        "status": STATUS[code],
        "since": datetime.strptime(rec["OPEN-DT"], "%d%m%Y").date().isoformat(),
    }
```

- An unknown code stops loudly. A translator that guesses is worse than none. Put that one record aside for a person, so the others can pass.
- The core's short copy of the name isn't in this contract. Names come only from the customer system.
- The mobile app no longer asks the core for each balance screen. It reads a copy that events keep fresh, and the core gets some rest. A payment still asks the core, because a copy can be a little old.

**5. A small shared language, not a big one.**

The bank agrees on only four shared words: customer, account, payment and branch.

> **Wait, why this?** Why not one full model for all data of the bank?
> A model for everything needs everybody's agreement for each change. After two years you often have a 400-page document and no working link.
> A few shared words cover most of the traffic. The rest is translated at one border, by the two teams that care.
> **The big model is better** when an industry already has it. Hospitals, payments and air travel have ready standards. Then take the standard, and don't invent your own.

**6. No trust without proof.**

In the old world, a call from inside the bank's network was simply accepted. Now each system has its own identity, and each door asks three questions: who are you, may you do this, and why do you need it?

```yaml
# access/customer.v1.yaml     reviewed every quarter by the customer team
- who: salary-system
  door: carry
  fields: [account_numbers, status]
  why: check that the account can receive a salary
  until: 2027-12-31
- who: loan-desk
  door: ask
  fields: [customer_id, full_name, status, since]
  why: show the customer at the desk
  until: 2027-06-30
```

Each use goes into the audit trail. Every entry carries a seal of the entry before it, so a quiet change can be found.

```python
import hashlib, json

def seal_of(body: dict) -> str:
    return hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()

def add_entry(log: list, who: str, did: str, what: str, why: str, at: str) -> None:
    before = log[-1]["seal"] if log else "start"
    body = {"who": who, "did": did, "what": what, "why": why, "at": at, "before": before}
    log.append({**body, "seal": seal_of(body)})

def first_broken(log: list):
    before = "start"
    for i, entry in enumerate(log):
        body = {k: v for k, v in entry.items() if k != "seal"}
        if entry["before"] != before or entry["seal"] != seal_of(body):
            return i                    # this entry, or the one before it, was changed
        before = entry["seal"]
    return None
```

- The seals show *that* an older entry changed. They don't notice a cut at the end, or a log that somebody rewrote completely. So a copy goes to storage where nobody can change or delete it.
- Write the customer's number into the log, never the customer's data. An audit trail full of names is a new danger.

**7. Give every contract a life, with an end.**

Old versions are the new strings. So each contract moves through these states, and the dates are public.

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Active: owner and first reader agree
  Active --> Leaving: a new version is active
  Leaving --> Active: new version is taken back
  Leaving --> Ended: 12 months over, no reader for 35 days
  Ended --> [*]
```

A contract ends only when two things are true. The promised 12 months are over, and the log shows no reader for 35 days. Yearly jobs hide from the second rule, so ask the tax people too.

### The design after

This is how the customer's data travels now.

```mermaid
flowchart TD
  core["Mainframe core"] --> acl["Translator<br/>speaks account.v1"]
  cust["Customer system<br/>owner of customer.v1"]
  acl --> doors
  cust --> doors["Three doors<br/>ask, tell, carry"]
  doors --> twelve["12 readers ask<br/>loan desk and others"]
  doors --> thirteen["13 readers listen<br/>SMS, cards and others"]
  doors --> six["6 readers get a file<br/>salary and others"]
  doors -.-> audit["Audit trail<br/>who, what, why"]
  watch["Nightly check<br/>finds new direct links"] -.-> cust
```

- The customer team can change its tables on any night. Only the contract is a promise.
- The doors are run by the platform team. The contracts belong to the owners of the data.

### Did it work?

In month nine, the team repeats the Friday on a practice copy. The field grows from 60 to 80 characters and gets another new name.

| Measure | Before | After nine months |
|---|---|---|
| Systems broken by a name field change | 23 | **0** |
| Time for such a change | 5 months | 9 days |
| Direct links in the bank | 312 | 138 |
| Links behind a contract | 0 | 174, with 61 contracts |
| Readers of the customer that are known | 8 of 31 | 31 of 31 |
| New address visible everywhere it's needed | next day | 99% within 3 minutes |
| Core load on salary Friday, 06:20 | 91% | 74% |

And here's what got worse, because something always does.

- **It isn't cheaper.** Upkeep of 138 links is 552 days a year. Three people run the hub, which is 660 days. Together that's 1,212 days, against 1,248 before.
- **One more place can fail.** In month six, the event broker stopped for 22 minutes. 46 systems got their news late. Nothing was lost, but Suresh's phone rang at 03:10.
- **A question takes 35 ms longer** through the ask door.
- **Some copies are a few minutes old.** Each screen with a copy now shows the time of its data.

"So we spend the same," says David, "and what did we buy?"

"Thursdays," says Manoj. "You bought normal Thursdays."

## 6 · Same shape, five other places

An integration layer isn't a banking idea. But its size must fit the place, and one of these five shouldn't have it at all.

### Scenario 1 · Health: the laboratory with fourteen listeners

A hospital group has 14 systems: beds, laboratory, X-ray, kitchen, pharmacy and billing. A new patient must be known to all of them within a minute. A blood result must reach the right ward, and the kitchen must hear about an allergy.

The shape fits well. The systems come from different suppliers and live 15 years or longer. They share a few things: patient, stay, order and result.

What you change: don't invent a canonical model. Health care has shared standards, such as HL7 FHIR, so use one. Put a translator in front of each older system.

What to watch: patient identity. If two records are joined by mistake, every system gets the mistake within a minute. So joining needs a person and an undo. And the kitchen needs "no nuts", not the diagnosis.

### Scenario 2 · Charity: three tools and one volunteer

A small library charity uses three bought products: a donation form, a mailing tool and an accounting tool. One volunteer copies 200 donations a week by hand, every Sunday evening.

A big hub would be silly here. But the shape in its smallest size is perfect: a rented iPaaS with two flows. A new donation creates a contact in the mailing tool. A nightly flow carries the day's sum to accounting.

What you change: no own servers, no canonical model and no team. Use the ready connectors.

What to watch: the flow that fails quietly. Let it send a message when it *didn't* run. Keep the login in the charity's name, not in the volunteer's. And look at the bill, because many of these services count each run or each message.

### Scenario 3 · Travel: one gate change, nineteen screens

At an airport, flight 218 moves from gate 7 to gate 23. The screens, the app, the cleaning team, the baggage belt and the wheelchair service must know it. That's 19 systems from 11 companies, and 600 changes on a busy day.

Here the tell door does most of the work. One system owns the flight and its gate. It publishes `flight.gate-changed`, and each company listens.

What you change: the event carries the full new state, not only "something changed". So a system that was down can continue from the last message. Give each company its own identity and only the flights it handles.

What to watch: order. If "gate 23" arrives before "gate 7", people walk to the wrong end of the building. Put a rising number in each event, and ignore a smaller one.

### Scenario 4 · Factory: the loud floor and the quiet office

A tile factory has 60 machines that speak industrial protocols, and an office system that plans orders. The planners want to know how many tiles left the oven. The machines send 900 values a second.

The shape fits, with one strong translator between the two worlds. On the floor side, it listens to machines. On the office side, it says only a few clear things: "order 5512 started", "4,200 good tiles, 60 broken".

What you change: the translator sums up. 900 values a second don't belong in an office system. And nothing from the office may command a machine directly. An order can be offered, and the floor accepts it.

What to watch: the network between them. The factory must run when the office system is down. So the translator stores its news and sends it later. [Chapter 15](#atl-c15) goes deeper into this.

### Scenario 5 · Start-up: the bus with six passengers

A meal-kit start-up has 9 engineers in one room. They run one main app and five small services, all their own. A new engineer comes from a big company. He proposes an ESB with a canonical model, "so that we do it right from the start".

It looks right, because the services exchange orders and customers. **But it's the wrong shape.** The six parts have one team and one release day. If a field changes, the same person can change both sides before lunch. A hub would add a place to run and a tool to learn.

**The better choice:** direct calls with typed contracts in one shared repository, and a test that runs both sides. Better still, ask why there are five services. A [modular monolith](#atl-c04) may remove most links completely.

What to watch: the first bought system, or the second team. That's the day to put a translator at that one border.

## 7 · A new page in the Atlas

**Saturday, 11:30, nine months later. The main branch, counter 4.**

The new counter has arrived. The seven pens now stand in a steel cup. No strings. A small card says: *Please use one. Please bring it back.*

"And do they come back?" asks Rohan.

David counts. "Seven on the first day," he says. "Today there are nine."

"Nine?"

"People left two." He's proud, as if they were his grandchildren.

Shweta bends down and looks at the two new pens carefully. "Unknown pens," she says. "Who owns these?" Then she writes a small number on each of them. Everybody laughs, but nobody stops her.

On the train to Bhopal, Rohan tries out his new knowledge. "So all links should go through a hub," he says.

"All?" asks Sunita.

"It depends."

Suresh takes the jar out of his bag. He brought it all the way. It rattles.

Rohan holds his rupee over it. "It depends on **who owns both ends**," he says slowly. "If one team owns both, link them directly. If not, put a contract between them. And build a hub only when many readers need the same thing."

The rupee goes back into his pocket. He's almost disappointed.

At home, Nisha writes the new page for the Atlas.

> **Integration hub.** For many systems of different ages and owners. It doesn't save money; it makes change safe. Three doors: ask, tell, carry. Keep the rules out of the pipe. *It costs:* a team that wakes up. *Remember:* the pen must not be tied to the counter.

The phone rings while the ink is still wet. It's Sarah from Mandi Bhav. "We've built the most beautiful price page in the country," she says. "It won a prize. And since then, farmers don't use it. They ring us up."

In the background, a rooster crows. It crows seven times.

"What's that?" asks Manoj.

"That," she says, "is how long our page takes."

**→ Next: [Chapter 13 · The page that woke up slowly](#atl-c13)**

## When to choose it, and when not

Use these signs in a first meeting.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| Who owns the systems? | Many teams, suppliers and countries | One team: direct calls, or a [modular monolith](#atl-c04) |
| How many readers does one piece of data have? | Five or more, with different needs | One or two: a direct link with a contract |
| How old are the systems? | From 1994 to last month | All new and alike: [events](#atl-c08) between services |
| Can you change both ends? | Often not, because it's a bought product | Yes: change both ends together |
| Must you prove who read what? | Yes, an auditor asks | No: simple logs are enough |
| What do people want? | To act on one customer or one order now | To analyse years of data: a [lakehouse](#atl-c16) |
| Where's the pain? | Every change breaks a stranger | Slow screens: first look at the [front end](#atl-c13) |

You may have outgrown one central hub when you see these signs.

- Teams wait more than two weeks for the hub team.
- Business rules appear in the hub, because "it was quicker there".
- Half of all messages go through the hub only to reach the same department.

**The next step:** split the hub by business area. Each area runs its own doors, with common rules for identity, names and logs. The middle becomes a set of rules and tools, not one big box.

## Use it in your own project

You can begin on Monday, without buying anything.

- [ ] Choose one important thing that many systems use, such as customer or order.
- [ ] Get its real readers from the logs of 35 days, not from a drawing.
- [ ] Give the thing one owner team. Write the name down.
- [ ] Write a contract with at most ten fields, and with the meaning of each field.
- [ ] Ask each reader what it does with the data. Then choose ask, tell or carry.
- [ ] Before any change, keep the old shape next to the new one. Remove it when the log shows no reader.
- [ ] Give each reader its own identity and an end date.
- [ ] Decide who wakes up when the middle breaks. If the answer is "nobody", don't build a middle.

This decision record is ready to copy.

```markdown
# ADR 012: Shared data moves through contracts, not through tables

## Status
Accepted. Owner: head of integration.

## Context
A renamed field broke 23 systems. 31 systems read the inside of the
customer system, and only 8 of them were known.

## Decision
- Each shared thing has one owner and one contract with a version.
- Three doors: ask (API), tell (event), carry (file).
- New links into another system's tables are not allowed.
- The integration layer translates and checks. It holds no business rules.

## Consequences
- Good: teams can change their inside without asking anybody.
- Bad: three people run the layer, also at night. Questions are 35 ms slower.
- Old links stay until their readers move. We don't move all of them.

## When we look again
When teams wait more than two weeks for a change in the layer.
```

This automatic check runs every night. It compares the links that were really seen with the links that are allowed.

```python
import csv, sys

def new_direct_links(seen_path: str, register_path: str) -> list:
    """seen = who really connected (from database, file and network logs)."""
    def pairs(path: str) -> set:
        with open(path, newline="") as f:
            return {(r["reader"], r["owner"]) for r in csv.DictReader(f)}
    seen = pairs(seen_path)
    if not seen:
        sys.exit("No links seen at all. Is the log collector broken?")
    return sorted(seen - pairs(register_path))

if __name__ == "__main__":
    strangers = new_direct_links("links_seen.csv", "links_register.csv")
    for reader, owner in strangers:
        print(f"NOT ALLOWED: {reader} reads inside {owner}. Use the contract of {owner}.")
    sys.exit(1 if strangers else 0)
```

These tools can help. Products change, so check the current docs.

| Need | On Azure | Open source | The plain option |
|---|---|---|---|
| Ask door | API Management | Kong, Apache APISIX | A web server with a list of allowed callers |
| Tell door | Service Bus, Event Grid | RabbitMQ, Apache Kafka | An outbox table that readers call every minute |
| Carry door | Data Factory, Blob Storage | Apache NiFi, SFTP server | A folder, a checksum and a receipt file |
| Flows and connectors | Logic Apps | Apache Camel | A small program for each flow |
| Contract tests | Any pipeline | Pact | A sample file that both sides test |
| Identity | Microsoft Entra managed identities | Keycloak | One key for each system, changed on a fixed day |

> **Why API Management for the ask door, and not Application Gateway?** Twelve systems ask for a customer, and the bank must know who asked and for which version. API Management has a key, a limit and a log for each caller. Application Gateway checks web attacks and spreads traffic, but it doesn't know a contract. **I'd change when** one web app needs protection and has no other systems as callers. [Duel in detail](#why-apim/h-api-management-or-application-gateway)

> **Why Service Bus for the tell door, and not Event Hubs?** Thirteen systems keep a small copy of the customer, and each one works at its own speed. A Service Bus topic gives each of them its own line and sets bad messages aside. Event Hubs keeps a history, but every reader must look after its own place in it. **I'd change when** new systems often need to read last week's changes again. [Duel in detail](#why-events/h-event-hubs-or-service-bus)

## What the story left out: reading old systems and their files

The story shows systems that read another system's insides. Sometimes you still must take data from an old system. Three traps wait there. The examples are for illustration.

**Reading another system's database.** Say the bank needs figures from an old loan program with no API. First ask what it can already do, such as writing a file or a report. If the database is the only way, use a login that can only read, and a copy if you can get one. A slow query must never stop the people at the counters. Let just one small service know the tables, and let everyone else ask that service. When an update changes the tables, you repair one place. Never write into the tables. The old program does extra work on each change, and a direct write skips it.

**Is the file complete?** A nightly file can be half written when you start to read it, and the import still ends without an error. Ask the sender for a sign that it's finished, such as a final file name or an empty "done" file. Ask for a last line with the row count and the total amount, and compare both. Load into a separate table first, check it, then switch in one step. This matters most with full files, where a missing line may delete a record.

**Placeholder values.** Old systems often hold made-up values, such as a birth date of 1 January 1900. The field had to be filled. Before you change it, ask what it means. Perhaps it means "unknown", or perhaps "this customer is a company". Translate it into a clear value with a reason, and keep the original too. Check who uses the field: for an age limit, "unknown" must never pass as "old enough". Count these values every month, and tell the owner of the source. If the count rises, somebody is still typing them.

## In plain English

Think of a street with twelve neighbours, before there was a post office.

Every family gave its house key to friends. If you wanted your brother's address, you went into his house and looked in the drawer beside the bed.

Then one Sunday, your brother moved the drawer. On Monday, five people stood in his bedroom and shouted that the address was gone. He'd never known that they came.

So the street made a new rule. No more keys. Each house has a letterbox and a window. If you need something, ask at the window. If something changes, a note goes to everybody who asked for notes. And the postman writes down which note went where.

Now your brother can put his drawer where he likes.

**Where this example does not fit.** A postman carries sealed letters, but an integration layer also translates them. And in a street, one lost letter is sad. In a bank, it must be found, repeated and explained. That's why real doors need receipts, retries and an audit trail.

## How to use this in an interview

These points show that you've seen real integration work, not only drawings.

- "First I'd find out who really reads this data. I'd use logs over at least one full month."
- "A hub reduces the number of links. It doesn't reduce coupling. Contracts do that."
- "I choose the door by need: ask for an answer now, tell many, carry a pile."
- "I'd put an anti-corruption layer before the mainframe, and leave the mainframe in place."

The same topic can sound weak or strong.

| Red flag | Strong answer |
|---|---|
| "We'll buy an ESB, and then everything is connected" | "Which four things do most systems share? I'd begin with one" |
| "Files are old, so we'll replace them all with APIs" | "186,000 lines once a day is a pile. A checked file is fine" |
| "Let's replace the mainframe first" | "It's correct and stable. I'd hide it behind a translator, then decide" |

**Follow-up question:** "Your hub is down for an hour. What happens to the bank?"

**Answer:** Tell and carry wait. The outbox keeps the news at the sender, and everything flows when the hub is back. For the ask door, I'd run several copies, and important screens keep a recent local copy with its time. Then I'd test it, first on a practice copy and later on a quiet day. We stop the hub and count lost messages. The number must be zero.

## Check your understanding

Try each question before you open the answer.

1. Why did 640 green tests not find the problem?

<details><summary>Answer</summary>

They tested the customer system and its eight known readers. The 23 broken systems weren't on any list. A test can't cover a reader that nobody knows.

</details>

2. The salary system doesn't use the name at all. Why did it break?

<details><summary>Answer</summary>

It read a fixed-width file. The name grew by 20 characters, so the account number moved 20 places to the right. The reader found spaces in the old place.

</details>

3. A company has 12 systems. How many direct links are possible, and how many with one hub?

<details><summary>Answer</summary>

12 × 11 ÷ 2 = 66 direct links are possible. With a hub, there are 12 connections. But the hub alone doesn't hide the inside of each system. You still need contracts.

</details>

4. Which shape would you pick, and why? A museum has a ticket shop, a door scanner and a newsletter tool. All three are bought products.

<details><summary>Answer</summary>

A small iPaaS, or two little flows. The museum can't change the products, and there are only two or three links. An own hub with a team would cost far more than it gives.

</details>

5. Which shape would you pick, and why? One team of seven runs three services. They change fields nearly every day.

<details><summary>Answer</summary>

Direct calls, with shared types and tests in one repository. Maybe even one modular monolith. The team owns both ends, so a hub would only slow it down.

</details>

6. Which shape would you pick, and why? A power company must send meter values of 2 million homes to five departments, once a night.

<details><summary>Answer</summary>

Managed files, or a table in a shared data platform. It's a large pile, once a day, and nobody waits for a single value. Millions of single calls would only add cost. Add a checksum, a count and a receipt.

</details>

7. What belongs in an anti-corruption layer, and what doesn't?

<details><summary>Answer</summary>

Translation belongs there: codes, names, formats, and a loud stop for unknown values. Business rules don't. "Dormant customers can't get a loan" lives in the loan system.

</details>

8. Manoj finds that the new shape costs nearly the same as the old one. Was it worth it?

<details><summary>Answer</summary>

It depends on how much a safe change is worth. The bank went from 5 months to 9 days for such a change, and from 23 broken systems to none. If the systems never change, the old links may be good enough.

</details>

## Key takeaways

- The inside of a system must not be its outside. Others may use only the contract.
- A drawing shows what people remember. Logs show who really comes, so read at least a full month.
- Three doors cover most needs: ask for an answer now, tell many, carry a pile.
- A hub makes the number of links smaller. Contracts make change safe. You need the second more than the first.
- Keep business rules out of the middle, and keep the shared language small.
- An old, correct system can stay. Put a translator in front of it.
- When you change something, keep the old shape beside the new one until the last reader has gone.

## What next?

Go on with the story, or go deeper into one part.

- Next chapter: [The page that woke up slowly](#atl-c13)
- How to replace an old system step by step: [Strangler fig and anti-corruption layer](#dp-strangler-acl)
- How to send news without losing it: [The outbox](#messaging-outbox)
- The Azure services one by one: [Integration on Azure](#azs-integration)
- The map of all shapes: [The Architecture Atlas](#atl-story)

Two questions for your team:

1. Which of our tables are read by a system that we don't own? How do we know?
2. If our most important field got a new name tonight, who'd call us tomorrow?

## Sources

- Enterprise Integration Patterns, Canonical Data Model: https://www.enterpriseintegrationpatterns.com/patterns/messaging/CanonicalDataModel.html
- Azure Architecture Center, Anti-corruption Layer pattern: https://learn.microsoft.com/azure/architecture/patterns/anti-corruption-layer
- Netguru, Enterprise application integration: https://www.netguru.com/blog/enterprise-application-integration
- IBM, What is enterprise application integration: https://www.ibm.com/think/topics/enterprise-application-integration
- Salesforce Trailhead, API-led connectivity: https://trailhead.salesforce.com/en/content/learn/modules/application-networks-and-api-led-connectivity-in-mulesoft/explore-api-led-connectivity
- Lewis and Fowler, Microservices (smart endpoints and dumb pipes): https://martinfowler.com/articles/microservices.html
- NIST SP 800-207, Zero Trust Architecture: https://csrc.nist.gov/pubs/sp/800/207/final
- Apache Camel: https://camel.apache.org/
- Pact, contract testing: https://docs.pact.io/
