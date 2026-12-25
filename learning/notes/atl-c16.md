---
title: Bazaar Bharat · Ch 16 · Two truths about Tuesday
track: The Architecture Atlas
date: 2026-12-23
summary: A chain of 380 shops asks two screens what it sold on Tuesday. It gets two answers, and orders 49,200 talking parrots on one of them. Which screen is right?
guess: B
decide: B
---

This chapter is about data, and about trust. A company looks at the same Tuesday through two windows and sees two different days. You'll learn the common shapes for data systems, and how to choose one by the question, not by the fashion.

## Learning objectives

After reading this page, you'll be able to:

- Explain warehouse, lake, lakehouse, lambda, kappa and data mesh in plain words.
- Find the difference between two numbers with a bridge, one reason at a time.
- Handle events that arrive late, and say when a day is final.
- Build one path with one rule, for live data and for old data.
- Choose a data shape by asking how fresh and how exact the answer must be.

## In short

Here's the whole chapter in plain words.

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Bazaar Bharat has two dashboards. The wall screen counts bills live. The finance page is made by a night job. For Tuesday they show 6.11 and 5.34 crore rupees. The buying desk believes the wall, and orders 18,000 lanterns too many.

The team compares the two, bill by bill. **The rule for "net sales" was written twice, by two teams, in two languages.** Over 18 months, one copy got all 14 changes and the other got only nine. Surprise: the true number was 5.46, so both were wrong.

The team builds one path. All bills go into one store. One rule makes the number, every five minutes and also for old days. Late bills repair their own day. The number is a little less fresh now, and there's only one of it.

This card sums up the shape. The seven marks at the end are the team's own judgement for a normal case.

| Card | Lakehouse with one path |
|---|---|
| What it is | Cheap file storage with real tables on top. Each number is made by one rule, for new and old data |
| Best for | Many questions about the same facts, large history, reports and machine learning together |
| Avoid it when | Your data fits in one database and a few reports are enough |
| Team it suits | At least a few people who like SQL, tests and tidy names |
| Where it runs | Cloud storage, with a query engine that you can start and stop |
| Hard part | Agreeing on what a word means, and who owns it |
| First sign you've outgrown it | Many departments wait in one queue for one data team |
| Simple to build | 3 of 5 |
| Easy to change | 3 of 5 |
| Easy to test | 3 of 5 |
| Grows with load | 5 of 5 |
| Stays up | 4 of 5 |
| Fast for the user | 3 of 5 |
| Low cost | 3 of 5 |

> **Related tracks:** [The medallion architecture](#de-elt-medallion) · [Delta Lake and streaming](#de-delta-streaming) · [Data contracts and quality](#de-quality-governance) · [Blobs, search and data pipelines](#sd-data-pipelines)

## Words you need

These words help you talk to a data team without fear.

| Word | Simple meaning |
|---|---|
| Batch | Work on a big pile of data, for example once a night |
| Stream | Work on each event soon after it comes |
| Warehouse | A database made for questions over much history, with clean tables |
| Lake | Cheap storage for files of every kind |
| Lakehouse | Files of a lake, with tables, safe changes and SQL on top |
| Lambda | Two paths: a slow exact one and a fast rough one |
| Kappa | One stream path. For old data, you play the log again |
| Change data capture (CDC) | Reading each change of a database from its log |
| Bronze, silver, gold | Raw data, clean data, and data ready for use |
| Event time | When it happened. *Arrival time* is when we heard about it |
| Watermark | A line that says "we don't wait for older events any more" |
| Semantic layer | One place where a business number gets its name and its rule |
| Data contract | A written promise about the shape and meaning of data |

## 1 · The client at the door

**Friday, 16 October, 10:15. Naksha House, Bhopal.**

It's three weeks before Diwali, the festival of lights. In the repair shop downstairs, somebody puts small lamps on a bicycle.

Linda, finance head of Bazaar Bharat, has brought two lanterns. They're made of green paper, and each has the shape of a parrot. She puts them on the table. A small sensor sees Rohan's hand.

"*Happy Diwali! Welcome!*" says the first parrot.

"*Happy Diwali! Goodbye!*" says the second one.

Everybody looks at the second parrot.

"It's made for shop doors," says Linda. "Two factories make it. Each one recorded the sentence itself." She closes her eyes for a moment. "We've bought 49,200 of them. But that isn't why I'm here. Or perhaps it is."

"What's the question?" asks Sunita.

"How much did we sell on Tuesday?"

"And what's the answer?"

"The wall says 6.11 crore. My finance page says 5.34. We've had three meetings. In the third one, somebody proposed the average."

One crore is ten million. So the two answers are 7.7 million rupees apart.

These are the numbers behind the two numbers.

| Metric | Value |
|---|---|
| Shops | **380** |
| Bills on a festival day | 380 × 900 = 342,000 |
| Lines on those bills, about 6 each | 2,052,000 a day |
| Sales in all Tuesday's bills | ₹6.00 crore, so about ₹175 a bill |
| Bills in a normal second | 342,000 ÷ 12 hours = about 8 |
| Wall screen for Tuesday | **₹6.11 crore** |
| Finance page for Tuesday | **₹5.34 crore** |
| Shops with a weak line | 22. They send their bills when the line is good |
| Parrot lanterns ordered | 4,100 a day × 12 festival days = 49,200 |

"Eight bills a second," says Manoj softly. "My phone could do that. This isn't a big data problem."

"Then what is it?" asks Linda.

"A big *word* problem," says Nisha. She takes out her name tags. "Who owns the word 'sales'?"

Nobody answers. The first parrot says welcome.

Shweta turns the wishes into tests.

| When… | the system must… | measured by… |
|---|---|---|
| two screens show net sales of one day | show the same number, to the rupee | an automatic comparison every hour |
| a shop's bills arrive nine hours late | add them to the day when they were sold | a test shop that sends late on purpose |
| finance changes the rule | need one change in one place, and also correct the old days | the days from "yes" to "live", target 2 |
| the shop software changes a field | stop before a wrong number is shown, and call the owner in 15 minutes | a broken file in the test system |

**Your guess.** Why does one Tuesday have two sales numbers?

- **A.** The shops with a weak line send bills late, so one screen is always behind.
- **B.** The rule for "sales" lives in two places, and the two copies don't agree.
- **C.** The live system repeats and loses messages when the shops are full.

## 2 · The shape, drawn slowly

"Forget the parrots for ten minutes," says Sunita. The second parrot says goodbye.

She draws the shape that data teams often call a **lakehouse**. The name sounds like a holiday. It means: the cheap storage of a *lake*, with the order of a *warehouse*. The important part in her drawing isn't the storage, though. It's that there's only one road.

```mermaid
flowchart TD
  shops["Shop systems<br/>380 of them"]
  other["Other databases<br/>stock, prices"]
  log["Front door<br/>a log of events"]
  bronze["Bronze<br/>exactly as it came"]
  silver["Silver<br/>clean, no doubles, right day"]
  gold["Gold<br/>net sales by day, shop, item"]
  meaning["Semantic layer<br/>one name, one rule, one owner"]
  use["Wall screen, finance page,<br/>buying desk, forecasts"]
  shops -- "bills" --> log
  other -- "each change" --> log
  log --> bronze --> silver --> gold --> meaning --> use
```

Each room has one job.

- **The front door** takes events and keeps them in order. Bills come as events. Other databases send each change through **CDC**, so nobody has to ask them all day.
- **Bronze** keeps the raw data, even when it's wrong. If your rule was bad, you can start again from here.
- **Silver** makes the data clean. It removes doubles, checks the fields, and gives each bill its true day.
- **Gold** answers business questions. Here the rule for net sales is used.
- **The semantic layer** gives the number one name. Every screen asks for `net_sales`. No screen has its own formula.

The three colours are a habit, not a law. Some teams need two rooms, and some need four.

### One request, step by step

Here's one bill from a shop with a weak line. It's sold on Tuesday evening, and it arrives on Wednesday morning.

```mermaid
sequenceDiagram
  participant S as Shop 114
  participant L as Log
  participant V as Silver
  participant G as Gold
  participant W as Any screen
  Note over S: Tuesday 20:40, bill for 2 parrots
  Note over S: the line is down all night
  S->>L: Wednesday 09:05, shop day is Tuesday
  L->>V: next run, 09:10
  V->>V: seen before? no. fields fine? yes
  V->>G: Tuesday was touched, build it again
  G-->>W: Tuesday is now 2 parrots higher
  Note over W: Tuesday is marked open until Thursday night
```

- The bill carries its own day. The arrival time is stored too, but it doesn't choose the day.
- Tuesday is built again *from zero* for that shop day. Nobody adds "a little more" to an old total.
- The screen says that Tuesday is still open. A number that can change must say so.

### Its rules

These five rules make it "one path".

1. **Each fact comes in once,** and the raw form is kept.
2. **Each number has one rule,** in one place, with a version and an owner.
3. **New data and old data run through the same code.** Only the amount is different.
4. **The day belongs to the event,** not to the moment when it arrived.
5. **Running it twice gives the same result.** That's called idempotent.

### Its family

These are the relatives. Look at the last column first: it's the sentence that you'd say in a meeting.

| Relative | How it works | Good when you say… |
|---|---|---|
| One database, plus a few reports | A copy of the shop database, and SQL | "We have some million rows and three questions" |
| Warehouse | Clean tables only, planned before loading | "Our questions are known, and they're about tables" |
| Lake | All files in cheap storage, order later | "We'll need the raw pictures and logs one day" |
| Lakehouse | Files plus safe tables and SQL | "Reports and machine learning use the same facts" |
| Lambda | A night path and a live path, joined at the end | "The live number may be rough, and we can pay twice" |
| Kappa | One stream path, and the log is played again for old data | "Seconds matter, and the team knows streams well" |
| Data mesh | Each department owns and offers its data as a product | "Forty teams wait for one data team" |

Two of them are often sold as opposites. In 2014 Jay Kreps asked why anybody should keep the same logic in two systems, as lambda does. He proposed one stream path, and playing the log again. Jimmy Lin answered later that there's no free lunch: one path also has a price. Both are worth reading.

**Data mesh** isn't a technology. It's a way to share ownership. You can have a mesh on a lakehouse, or on five warehouses.

## 3 · The day it went wrong

Nobody at Bazaar Bharat wanted two truths. They came one at a time.

### Why it looked right

For six years there was one night job. It ran at 02:00 and made the finance page. It was slow and good.

Then the shops asked for something live. "At eleven in the morning, tell us which shelf is getting empty." That's a fair wish, and a night job can't do it.

So a second team built a live path beside the first one. This drawing shows both.

```mermaid
flowchart TD
  shops["380 shops"]
  night["Night job, 02:00<br/>finance data team, SQL"]
  live["Live counter<br/>web team, C sharp"]
  fin["Finance page<br/>5.34 crore"]
  wall["Wall screen<br/>6.11 crore"]
  buy["Buying desk"]
  shops --> night --> fin
  shops --> live --> wall --> buy
```

It's the lambda shape, and it was a sensible choice at that time. The night path gives the exact number. The live path gives a quick one. On the first day the two numbers were 0.3% apart, and everybody was proud.

After that good first day, nobody planned to compare the two numbers again.

### What happened

This is the week, hour by hour.

| Time | Event |
|---|---|
| Tuesday 13 October, 09:00 | The festival offer starts: "Take two parrots, pay for one" |
| 23:59 | The wall shows ₹6.11 crore. A record. People clap |
| Wednesday 02:00 | The night job runs. The finance page shows ₹5.34 crore |
| 08:50 | The buying desk reads the wall: 4,100 parrots sold. It orders 4,100 × 12 = 49,200 |
| 10:00 | First meeting about Tuesday |
| Thursday 15:00 | Third meeting. Somebody proposes the average |
| Friday 09:00 | The factories say: all parrots are painted in your green. We can't take them back |
| Friday 10:15 | Linda at Naksha House |
| Monday 19 October | Four lorries arrive. There's room for 30,000 parrots. The rest go to the meeting room |

Each parrot has a sensor. When one of them speaks, the next one sees something move.

### The war room

On Friday at noon, the two teams join the same call. They've worked on the same floor for a year and a half.

```plaintext
#tuesday                                                    Friday

linda         12:01  one question. how much did we sell on tuesday
rohan         12:02  the wall is a stream so it's newer! streams are the future
manoj         12:02  the future is 7.7 million rupees too high
shweta        12:03  or finance is too low. how will we know?
nisha         12:06  I've put a tag on each screen: "who made you?"
nisha         12:07  both say net sales. two owners. they've never met in code
suresh        12:09  is a cancelled bill a sale?
linda         12:09  of course not!
suresh        12:10  the wall thinks it is
rohan         12:14  so finance is right. good. done. lunch?
nisha         12:15  wait. 22 shops sent bills on wednesday at nine
nisha         12:16  the night job runs at two. it never looked back
linda         12:17  you're saying that MY number is wrong too?
nisha         12:19  tuesday was 5.46. nobody has that number. not one screen
sunita        12:20  two parrots. two recordings. one sentence
linda         12:21  please don't make them move
```

### You decide

It's Friday, 12:30. The next festival order must go out on Monday morning. What do you do first?

- **A.** Turn off the wall screen, and use only the night number until everything is repaired.
- **B.** Give both numbers honest names, make the repaired night number the only one for money, and start on one path.
- **C.** Copy the missing rules into the live code this weekend, so that both screens agree on Monday.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** It removes one wrong number and keeps the other one. The night number misses ₹0.12 crore of late bills. And in the busiest three weeks of the year, the shops can't see their empty shelves any more. The wall is bad at money, but good at shelves.

**B.** This is the best choice. "Bills so far, nothing taken off" is a true name for the wall. The night job gets one small change: it builds the last seven days again, not only yesterday. By Monday there's one number for orders. Then you can change the shape calmly.

**C.** It works, and that's the danger. On Monday both screens agree, and everybody relaxes. The rule still lives in two places, and the 15th change comes in some weeks. Also, the live counter uses the arrival day, so it needs more than a copied rule.

</details>

## 4 · Finding the cause

Nisha doesn't start with 342,000 bills. She starts with one.

### Step 1 · Follow one small bill

Shop 114, Tuesday, 18:22. A customer wants parrots. The cashier scans one. Then she remembers the offer, cancels the bill, and scans two.

```plaintext
time   event    bill        line  item    kind   units  rupees
18:22  line     114-20931   1     parrot  sale   1      150
18:23  cancel   114-20931
18:24  line     114-20932   1     parrot  sale   2      150

customer went home with          2 parrots, paid 150
night job counted                2 parrots, 150
wall screen counted              3 parrots, 300
```

- The offer made this happen all day. In 380 shops, cashiers cancelled and started again.
- So the wall was *most* wrong for the one product that everybody was watching.

### Step 2 · Build a bridge between the two numbers

A **bridge** is a list of reasons that leads from one number to the other. Each step must be proved with a query. No step may be called "other".

| From the finance page to the wall | Crore rupees |
|---|---|
| **Finance page, night job at 02:00** | **5.34** |
| The wall doesn't take off returns | + 0.41 |
| The wall doesn't take off cancelled bills | + 0.13 |
| Tuesday's bills that arrived between midnight and 02:00 | − 0.07 |
| *Monday's* bills that arrived on Tuesday morning | + 0.30 |
| **Wall screen** | **6.11** |

Then she adds one more line that neither screen has. Bills worth 0.12 crore came on Wednesday at nine, after the night job. So the true Tuesday is 5.34 + 0.12 = **5.46 crore**.

She does the same for the parrots, and gets three answers to one question. The night job says 2,540 parrots, the wall says 4,100, and the truth is 2,600.

- Needed: 2,600 × 12 = 31,200 parrots. Ordered: 49,200.
- The difference is **18,000 parrots**, at ₹90 each. That's ₹16.2 lakh of paper birds, in the story's own prices. (One lakh is 100,000.)

### Step 3 · Put the two rules side by side

This is the night job. It has been changed many times, and each time with care.

```sql
-- night job, 02:00, only for yesterday
SELECT shop_day, item,
       SUM(CASE kind WHEN 'return' THEN -rupees ELSE rupees END) AS net_rupees
FROM   bill_line b
WHERE  shop_day = :yesterday
  AND  NOT EXISTS (SELECT 1 FROM cancelled c WHERE c.bill_id = b.bill_id)
GROUP  BY shop_day, item;
```

And this is the live counter.

```csharp
void OnBillLine(BillLine m)
{
    if (!seen.Add((m.BillId, m.Line))) return;          // the same message twice
    if (m.Kind == "return") return;                     // "returns: later" (18 months ago)
    var day = DateOnly.FromDateTime(clock.ShopNow);     // the day when it ARRIVED
    var key = (day, m.Item);
    totals[key] = totals.GetValueOrDefault(key) + m.Rupees;
}
```

- The live code skips returns, and doesn't take them off.
- It has never heard of the "cancel" event. That event was added later.
- It takes the day from the clock on the wall, not from the bill.
- And the SQL has a weak place as well: `:yesterday` runs once, and never looks back.
- Both also add up the units in the same way. That part is left out here.

### Step 4 · Read the history of one rule

Shweta asks both code stores the same thing: who changed the sales rule, and when?

```plaintext
rule changes in 18 months             night job   live counter
gift cards aren't sales                  yes          yes
staff test bills don't count             yes          yes
returns are taken off                    yes          "later"
new event: cancelled bill                yes          -
shop day ends at 01:00 for late shops    yes          -
...
total                                    14           9
```

Five changes never arrived on the other side. Not one of them was forgotten by a careless person. The finance team *couldn't know* that a second copy existed, because nothing in their code said so.

### Red herring: "The live system counts some messages twice"

This was Rohan's theory, and he had proof. In the log of Tuesday there were 212 bill lines with the same number twice. Streams really do that: a message can come again when an answer is lost.

So Nisha counted what happened to those 212. The line `seen.Add` stopped every one. She also replayed Tuesday without doubles, and got 6.11 again. The doubles were real, and they changed nothing. The [delivery chapter](#messaging-delivery) shows why every stream needs that line.

### The root cause

**The rule for "net sales" was written twice, once in the night path and once in the live path. Nothing kept the two copies the same.**

It began in the first week. The live team *read the rule* in the SQL job, and *wrote it again* in their own language. Nobody saw it as a decision.

Three other things made it worse.

- **Both screens had the same title.** Two different numbers wore one name.
- **Nobody owned the word.** Finance owned a job, the web team owned a screen, and "net sales" had no owner.
- **Neither path could repair the past.** The night job looked once at yesterday. The wall used the arrival day.

With one copy, a wrong rule gives a wrong number, and somebody sees it. With two copies, you get something worse: a discussion.

## 5 · The better shape

The festival doesn't wait. So first a safe number, and then a better road.

### Phase A · Stop the pain

All of this is done by Monday morning.

| Action | Side effect |
|---|---|
| The wall gets a new title: "Bills so far today. Returns and cancelled bills not taken off" | A long title, and some sad faces. The records look smaller now |
| Orders use only the finance number, and the buying system blocks the wall as a source | Orders go out at 10:00, not at 08:50 |
| The night job builds the last seven days again, every night | Old days can change. Linda must explain this to the auditors |
| Each number shows its state: open or closed | People ask "why is Tuesday open?" for a week |

After the first run, the finance page shows ₹5.46 crore for Tuesday. It's the first time that anybody sees the true number.

### Phase B · Change the shape

Nisha leads this part. It has six steps.

**1. One front door, with a promise.** Every shop sends the same events, and both sides sign a **data contract**. It isn't a legal paper. It's a file that a machine can check.

```yaml
# contracts/bill_line.yaml
name: bill_line
owner: shop-systems                 # who gets the call
consumers: [finance, buying, wall-screen]
fields:
  bill_id:  { type: text, required: true }
  line:     { type: integer, required: true }
  shop_day: { type: date, required: true, meaning: "the day of the sale, not of the upload" }
  item:     { type: text, required: true }
  kind:     { type: text, allowed: [sale, return] }        # a cancel is its own event
  units:    { type: integer, min: 1 }
  rupees:   { type: integer, min: 0, meaning: "what the customer paid, with tax" }
quality:
  - doubles of (bill_id, line) are allowed, and removed in silver
  - 90 percent of the bills arrive within 10 minutes, all within 48 hours
change_rule: "a new field is fine; a new meaning needs a new version and 30 days"
```

There's an open format for such files, the Open Data Contract Standard. Your own small file is also a good start.

**2. One rule, one function.** This is the heart of the new shape. New events and a replay of 18 months use the same function. You can run it.

```python
# one_path.py
import sqlite3

RULE = """
INSERT INTO gold_net_sales (shop_day, item, units, net_rupees)
SELECT shop_day, item,
       SUM(CASE kind WHEN 'return' THEN -units  ELSE units  END),
       SUM(CASE kind WHEN 'return' THEN -rupees ELSE rupees END)
FROM   silver_bill_line b
WHERE  shop_day = ?
  AND  NOT EXISTS (SELECT 1 FROM silver_cancel c WHERE c.bill_id = b.bill_id)
GROUP  BY shop_day, item
"""

def new_lake():
    db = sqlite3.connect(":memory:")
    db.executescript("""
      CREATE TABLE silver_bill_line (bill_id TEXT, line INT, shop_day TEXT, item TEXT,
             kind TEXT, units INT, rupees INT, PRIMARY KEY (bill_id, line));
      CREATE TABLE silver_cancel  (bill_id TEXT PRIMARY KEY);
      CREATE TABLE gold_net_sales (shop_day TEXT, item TEXT, units INT, net_rupees INT);
    """)
    return db

def load(db, events):
    """Live mode sends 5 minutes of events. A replay sends 18 months. Same function."""
    days = set()
    for e in events:
        if e["kind"] == "cancel":
            db.execute("INSERT OR IGNORE INTO silver_cancel VALUES (?)", (e["bill_id"],))
        else:
            db.execute("INSERT OR IGNORE INTO silver_bill_line VALUES "
                       "(:bill_id, :line, :shop_day, :item, :kind, :units, :rupees)", e)
        days.add(e["shop_day"])
    for day in days:                       # build each touched day again, from zero
        db.execute("DELETE FROM gold_net_sales WHERE shop_day = ?", (day,))
        db.execute(RULE, (day,))
    db.commit()
```

- `INSERT OR IGNORE` and the key remove doubles. That's the job of silver.
- `days` holds only the days that were touched. A late bill repairs its own day, and no other. So a cancel must carry the day of *its bill*, not the day of the cancelling.
- The shop column and the check for closed days (part 3) are left out, to keep the code short.
- Deleting and building again sounds rough. It's what makes a second run harmless.
- On a real lakehouse, one "replace this day" command does both steps together, so no reader ever sees an empty day.

**3. A day that can close.** Waiting for the last bill forever isn't possible. So the team chooses a line, a **watermark**: 48 hours. Until then, a day is *open* and may change. After that it's *closed*. A bill that comes even later goes into a small list called "late corrections", and finance decides. Auditors like this much more than a silent change.

A replay needs the same care. It writes old days into a new table first, and finance compares before anything closed is replaced.

**4. One name for one number.** The semantic layer holds the definition. Screens, sheets and the buying system ask for the name.

```yaml
# metrics/net_sales.yaml
metric: net_sales
owner: Linda, finance                       # one person, not a team name
means: "What customers paid for what they kept. Returns and cancelled bills are out."
source: gold_net_sales.net_rupees
by: [shop_day, shop, item]
state: open for 48 hours after the shop day, then closed
not_the_same_as:
  bills_so_far: "a live count for shelves, never for orders"
```

The last lines are Nisha's favourite. A good definition also says what the number is *not*.

**5. A live count that knows its place.** The shops still need to see an empty shelf in seconds. So `bills_so_far` stays, with its own name and colour. It reads the same front door. It counts and does nothing else, and it has no rupees on it.

**6. Old and new side by side.** For 14 days, the new path runs beside the night job. Each difference gets a bridge. On day 3 they find 0.02 crore: gift cards, sold with a bill of another type. On day 9 the difference is zero, and it stays zero. Then the night job is switched off, with a small ceremony and one parrot.

> **Wait, why this?** Why not the pure kappa shape, with a real stream engine and a number every second? Because nobody at Bazaar Bharat would act differently if net sales were only five seconds old. Five minutes are enough for a wall. A small job every five minutes is easier to run, to test and to repair at night. But kappa is better when seconds bring money or safety: card fraud, a machine that gets hot, or prices that change all the time. Then you pay for people who know streams, because the hard cases come at 3 a.m.

This picture puts the company's questions where they belong. Up means "it must be exact". Right means "it must be fresh".

```mermaid
quadrantChart
  title Ask the question first
  x-axis "Can wait" --> "Must be fresh"
  y-axis "Roughly right" --> "Exactly right"
  quadrant-1 "Expensive, ask twice"
  quadrant-2 "Tables, then close the day"
  quadrant-3 "A simple report"
  quadrant-4 "A live count"
  "Tax report": [0.10, 0.92]
  "Net sales": [0.38, 0.82]
  "Festival order": [0.30, 0.68]
  "Yearly trend": [0.15, 0.30]
  "Empty shelf": [0.85, 0.28]
  "Card payment": [0.90, 0.90]
```

Only one point is in the expensive corner. Card payments belong to the payment system, and not to the data platform at all.

### The design after

It's the drawing from section 2, now with real names.

```mermaid
flowchart TD
  shops["380 shops<br/>contract checked"]
  log["One log of events"]
  bronze["Bronze: raw bills<br/>kept 18 months"]
  silver["Silver: no doubles,<br/>true shop day"]
  rule["One rule, every 5 minutes<br/>same code for replays"]
  gold["Gold: net sales<br/>open 48 hours, then closed"]
  metric["Metric net sales<br/>owner: finance"]
  shelf["Bills so far<br/>only for shelves"]
  fin["Finance page"]
  wall["Wall screen"]
  buy["Buying desk"]
  shops --> log --> bronze --> silver --> rule --> gold --> metric
  metric --> fin
  metric --> wall
  metric --> buy
  log --> shelf --> wall
```

### Did it work?

The team measures for four weeks after the change.

| Measure | Before | After |
|---|---|---|
| Biggest daily difference between two screens | ₹0.77 crore | **0** |
| Late bills in the right day | only until 02:00 | all within 48 hours |
| Time to change the rule | 11 days, in one or two places | 2 days, in one place |
| Hours a month spent on "whose number is right?" | 46 | 5 |
| Age of net sales on the wall | 5 seconds | **5 minutes** |
| Running cost a month, illustrative | ₹3.9 lakh | ₹2.8 lakh |

And here's what got worse.

- **The wall is slower.** The number moves every five minutes. Some managers miss the running digits.
- **Numbers move after midnight.** An open day can change, and people had to learn that this is honest.
- **One path means one place to fail.** If the job stops, both screens are old. So each screen shows the time of the last good run.
- **Tables need care.** Many small runs make many small files, and a weekly job must tidy them.
- **Raw data is a duty too.** Bronze forgets nothing. So names and phone numbers of customers are removed or masked at the front door, and there must be a way to delete one person's data.
- **A full replay of 18 months took 9 hours.** Nobody needs it often, but you must plan it.

## 6 · Same shape, five other places

The question "which number, how fresh, how exact?" works everywhere. The answers are different each time.

### Scenario 1 · Game: a season of nine million matches

A phone game has 400,000 players a day. The studio wants to know which hero is too strong. Players also want their own win count, at once, after each match.

The shape fits the first wish well. Matches go into bronze, and one rule makes "fair win rate" for each hero. When the designers change the rule, they replay the whole season. What changes: the player's own win count doesn't come from here. The game server keeps it, because it must be exact and instant for one person.

What to watch: matches played offline. A player on a train sends 30 matches in the evening. Use the match time, and close a day after 72 hours. Also watch the word "active player". Marketing and finance will each want their own. Give them two names on the first day.

### Scenario 2 · Science: ten years of bird songs

A research group has 60 microphones in a forest. They record 2 terabytes a month. A model listens and writes: "this bird, at this time, 80% sure". Each year there's a better model.

Here the raw room is the treasure. Bronze keeps the sound files for ever. Silver holds the model's answers, *with the version of the model*. When a new model comes, the group replays ten years and writes a new silver. The old one stays, so that an old paper can still be checked.

What changes: nothing is live. A small batch once a week is enough, and no stream is needed. What to watch: the replay is expensive. Ten years are 240 terabytes. Test the new model on one month first, and only then start the big run. And write the licence of the data beside the data, or nobody else can use it.

### Scenario 3 · Start-up: three people and a beautiful plan

A young company sells language lessons. It has 5,000 customers, 2 gigabytes of data and three engineers. One of them has just read this chapter, and draws a lakehouse with bronze, silver, gold and a stream.

It looks right, because the words are the same: raw data, clean data, one number. But the shape is wrong here. All the data is in one PostgreSQL database already. There's nothing to bring together.

The better choice: a read copy of that database, one SQL view called `net_sales`, and a small dashboard tool. The *rules* of the shape still help: one definition, one owner, event time. The *machines* don't. What to watch: the day when a second big source comes, or when a report needs minutes and disturbs the lessons. A small warehouse is the next step then, not a lake.

### Scenario 4 · Bank: the loan report that must be repeated

A bank sends a loan report to the regulator each month. A year later, somebody asks: "On the last day of March, how did you get this figure?" The answer must be the *same* figure, with every step.

The lakehouse fits, because its tables usually keep older versions, and the raw data is still there. What changes: closing is a formal act. A person signs, and the closed month never changes. Corrections go into the next month as separate lines.

What to watch: "keep older versions" often has a time limit in the settings. A cleaning job can delete the version that the regulator asks for. So copy each signed month to its own table. Also store the version of the rule with the figure. A figure without its rule is only a number. The [quality and governance chapter](#de-quality-governance) goes deeper.

### Scenario 5 · Music: the song that was played on a mountain

A music service pays artists by the number of plays. Many people listen offline. A phone can send its plays two weeks later, from a hotel after a long walk.

So "how often was this song played in May?" has no quick exact answer. The service shows artists a live number, called "early count". For payment, it closes May on the 20th of June. Plays after that go into the next payment, and the artist sees them as "late plays".

What changes: the watermark is long, about 20 days, and money depends on it. So the rule stands in the artist's contract, not only in the code. What to watch: fraud. Somebody's computer plays one song 40,000 times. Mark such plays in silver, never delete them in bronze, and let the rule leave them out. Then you can explain it.

## 7 · A new page in the Atlas

**A Thursday in November, 17:30. Naksha House.**

The festival is over. In the meeting room of Bazaar Bharat, there are still 6,000 parrots. The others went to school fairs, at half price. Linda has written the loss into the books herself, in the correct month.

She has brought one parrot for the team. Suresh has opened it with his smallest screwdriver.

"The factory took *one* recording this time," she says. "Both factories. One file."

"*Happy Diwali! Welcome!*" says the parrot.

"And if the sentence changes?" asks Sunita.

"Then it changes in one place. And before you ask: yes, it has an owner. Me."

Nisha hangs a small name tag around the parrot's neck. It says: *I repeat what I'm told. Ask who told me.*

Rohan is quiet today. On Monday he fell in love with stream engines. "I want to know something," he says. "Fresh number or exact number, which one is better? It depends…"

The jar stands there. Somebody has put a parrot sticker on it.

"It depends on what you do next," he goes on quickly. "If you fill a shelf in the next ten minutes, take the fresh one. If you pay, order or report, take the closed one. And never give both the same name."

"No coin," says Manoj, and he sounds a little sad.

Sunita writes the page.

> **Lakehouse with one path.** Fits: many questions about the same facts, with a long memory. Costs: care for tables, patience for five minutes, and a real talk about words. One fact, one road, one rule, one name, one owner. *Two parrots may speak. Give them one recording.*

She hangs the lantern above the Atlas. Each time somebody opens the book, it says welcome.

At six o'clock the phone rings. A calm voice introduces herself: Lisa, service head of Nagrik Mitra. They help people with government forms.

"I've heard that you had one question with two answers," she says. "I envy you. I have one question, nine helpers, and a new answer every time."

"Nine people?" asks Sunita.

"Nine agents. AI agents. They're very polite to each other."

**→ Next: [Chapter 17 · Nine agents for one letter](#atl-c17)**

## When to choose it, and when not

Take your most important question, and read this table with it in your hand.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| Sources | Five or more, of different kinds | One database: a read copy and views |
| History | Years, and you'll want to calculate it again | Only the last weeks count: a normal table |
| Users of the data | Reports *and* machine learning | Only known reports on clean tables: a warehouse |
| Freshness | Minutes to a day | Seconds, and somebody acts on it: kappa, or [events](#atl-c08) |
| Exactness | A day can be open, then closed | Exact at once, for one customer: the source system itself |
| Organisation | One data team can still answer everybody | Many departments wait: add data mesh ownership |

These signs say that you've outgrown it:

- **Requests to the data team wait for weeks.** Next step: departments own their gold tables, with contracts and common rules. That's the useful part of a data mesh.
- **Somebody exports gold to a sheet every morning, and changes it.** A rule is missing in the shared place. Ask which one, and add it.
- **The five-minute job needs six minutes.** Next step: smaller pieces, or a real stream engine for that one table.
- **One table has 200 columns.** Next step: split it by question, and give each part an owner.

## Use it in your own project

This is your Monday list.

- [ ] Choose one number that people discuss. Ask three people how it's calculated.
- [ ] Search all code for that rule. Count the copies: SQL, services, reports, sheets.
- [ ] Take one day, and build a bridge between two versions. Don't accept "other".
- [ ] Give the number one owner with a name and a phone.
- [ ] Write what the number is *not*.
- [ ] Look at your late events. How late are the slowest 1%?
- [ ] Decide when a day closes, and show "open" or "closed" on the screen.
- [ ] Try to calculate an old month again. If you can't, start keeping raw data today.

Here's a decision record that you can copy.

```markdown
# ADR 016: One path and one rule for net sales

Status: accepted · Date: 2026-10-26 · Owner: finance

## Context
Net sales is calculated in a night job and in a live counter.
On 13 October they differed by 0.77 crore rupees. Both were wrong.
22 shops send bills up to one day late.

## Decision
All bills go through one log into bronze, silver and gold tables.
One rule makes net sales every 5 minutes. A replay uses the same code.
A day stays open for 48 hours. Then it's closed.
The live count for shelves gets another name and shows no money.

## Consequences
+ One number, one owner, one place to change.
- Net sales can be 5 minutes old. Open days can change.
- One path is one place to fail, so we show the time of the last good run.

## When we look again
A decision needs net sales in seconds, or the 5-minute run takes over 4 minutes.
```

This **fitness function** guards the most important rule: live and replay must agree. It sends the same events in a messy way, twice and out of order, and compares.

```python
# test_one_path.py
import random
from one_path import new_lake, load

def result(db):
    return db.execute("SELECT * FROM gold_net_sales ORDER BY 1, 2").fetchall()

def test_live_and_replay_agree(events):
    whole = new_lake()
    load(whole, events)                              # everything at once
    messy = events + random.sample(events, 50)       # 50 messages come twice
    random.shuffle(messy)                            # and all of them out of order
    live = new_lake()
    for i in range(0, len(messy), 20):               # in small pieces
        load(live, messy[i:i + 20])
    assert result(live) == result(whole)
```

These tools fit the rooms. Names and features change quickly here, so check the current docs.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Front door | Event Hubs | Kafka | A folder where shops put files |
| CDC | Data Factory or Fabric connectors | Debezium | A `changed_at` column and a query |
| Storage with tables | Data Lake Storage with Delta, or OneLake in Fabric | Delta Lake, Apache Iceberg, Hudi | PostgreSQL |
| The rule | Databricks or Fabric jobs | dbt, Spark or Flink | A SQL view |
| Semantic layer | Power BI semantic model | dbt metrics (MetricFlow), Cube | One view with one name |
| Contracts and checks | Microsoft Purview, with your own tests | Data Contract CLI, Great Expectations | A YAML file and ten SQL checks |

> **Why Event Hubs, and not Service Bus?** A rule may be wrong, and then the team must count old bills again. Event Hubs Standard keeps each bill for up to 7 days, and any reader can start from an earlier place. Service Bus deletes a message when the work is done. The 342,000 bills a day alone would fit both. **I'd change when** each bill is one job for one program. [Duel in detail](#why-events/h-event-hubs-or-service-bus)

## What the story left out: finding the hole between two totals

Sometimes the rule is the same on both sides, and the totals still differ. Then rows are missing or doubled somewhere. **Reconciliation** means comparing two sets of data and explaining each difference.

**Narrow the difference, don't read rows.** Cut both totals by day, then by shop, then by product group, and compare each piece. If every shop misses a little, suspect something general, such as a rule. If a few shops miss a lot, look there. Note the first day it happens, and ask what changed then. Compare two numbers: the count of bills and the amount. A lower count means whole bills are missing. The same count with a lower amount means lines or prices are wrong. When the piece is small, list the bills that one side has and the other lacks. Look for what they share. Look in both directions, because two opposite mistakes can hide each other.

**A key for removing doubles must be unique everywhere.** A job often drops repeated bills by some key. If the key is only the bill number, it works while one central system gives out numbers. It fails when each till counts by itself. Then two shops both have bill 57, and the job deletes a real sale. Before you trust a key, ask who creates it and when it starts again. A safer key may be shop, till, business date and bill number.

This query shows removed bills that differ from the one you kept. The names are for illustration.

```sql
SELECT bill_no, COUNT(DISTINCT CONCAT(shop_id, '|', till_id, '|', sold_at, '|', amount)) AS variants
FROM   raw_bills
GROUP  BY bill_no
HAVING COUNT(DISTINCT CONCAT(shop_id, '|', till_id, '|', sold_at, '|', amount)) > 1;
```

A true double has the same shop, till, time and amount. Also check every night that rows in equal rows out plus rows removed.

## In plain English

Two brothers have a small tea stall. Both write down the day's money.

The older one counts the cash box at night. He takes away the money for broken glasses. The younger one stands at the counter and makes a line on the wall for each glass of tea. On Friday the box says 1,840 rupees, and the wall says 212 glasses, which would be 2,120.

They argue until ten. The older one says, "You can't count." The younger one says, "You lost money." In the end their mother comes. She asks only one thing: "When a guest sends the tea back, what do you do?" The older one takes it off. The younger one leaves the line on the wall.

Both brothers can count, and no money is lost. They only had two rules for one word. So the mother writes one rule on a card, and hangs it between them.

**Where this example does not fit.** Two brothers can solve it in one evening, because they can see each other. In a company, the two teams don't know about the second wall. Also, a tea stall doesn't need yesterday again, and you will.

## How to use this in an interview

These sentences show judgement, and not only names of tools.

- "I start with the question: what will you do differently when you have this number, and how soon?"
- "In a lambda design, the storage isn't the problem. The same logic in two code bases is."
- "I keep raw data, so I can calculate again. Then live and history can use the same code."
- "I separate event time from arrival time, and I tell users when a day closes."
- "Data mesh solves an ownership problem. It doesn't solve a slow query."

The next table shows weak and strong answers to common questions.

| Red flag | Strong answer |
|---|---|
| "We need real time" | "What changes if it's five minutes old? If nothing, five minutes is cheaper and easier to repair" |
| "The stream is exactly-once, so the numbers are right" | "That's about messages. The rule, late events and cancelled bills can still make the number wrong" |
| "We put everything in the lake first" | "Raw data needs a contract and an owner, or nobody will trust it" |
| "Bronze, silver and gold are required" | "They're a habit. The rule is: keep raw, clean once, define once" |

**Follow-up:** "A bill arrives 40 days late, and the month is closed and reported. What do you do?" *Answer:* The closed month doesn't change. The bill goes into bronze as always, with both times. Silver marks it as late for a closed day. It appears in the current month, on a separate line called "late corrections". If such lines become big, the closing time is wrong, or one shop has a real problem.

## Check your understanding

Try each one before you open the answer.

1. Why wasn't the finance page right either?
<details><summary>Answer</summary>
The night job ran once, at 02:00, and only for yesterday. Bills worth ₹0.12 crore came at nine on Wednesday. Nobody ever looked at Tuesday again, so the page stayed at 5.34 and the true number was 5.46.
</details>

2. What's the main difference between lambda and kappa?
<details><summary>Answer</summary>
Lambda has two paths, a batch one and a live one, and the logic exists in both. Kappa has one stream path. When the logic changes, you play the stored log again through the new code.
</details>

3. Which shape would you pick, and why? A hospital group wants a monthly report from one database with 30 million rows. The report runs for 20 minutes and slows the system.
<details><summary>Answer</summary>
A read copy of the database, or a small warehouse, loaded at night. There's one source and one known question. The pain is only that the report disturbs daily work. A lakehouse would add storage layers and tools that nobody needs yet.
</details>

4. Which shape would you pick, and why? A payment company must stop a stolen card within two seconds.
<details><summary>Answer</summary>
A stream path, in the kappa style, close to the payment itself. Seconds bring money here. Keep the raw events too, so that the team can train a better model and replay old weeks. The monthly report can still come from tables.
</details>

5. Which shape would you pick, and why? A group of 45 companies has one data team of eight. A new report takes four months.
<details><summary>Answer</summary>
Keep the storage, and change the ownership: data mesh ideas. Each company or department owns its gold tables, with contracts and common naming rules. The central team offers the platform and the checks. A faster engine wouldn't make the queue shorter.
</details>

6. Your bridge has a line "other: 0.04". Why shouldn't you accept it?
<details><summary>Answer</summary>
Because "other" can hide two big errors that cancel each other, for example +0.90 and −0.86. Next month they may not cancel. Each line needs a query that proves it.
</details>

7. Why does the code delete a day and build it again, when it could just add the late bill?
<details><summary>Answer</summary>
Adding isn't safe to repeat. If the job stops in the middle and starts again, the bill is added twice. Building from zero always gives the same result, however often you run it.
</details>

8. The wall now shows both `net_sales` and `bills_so_far`. Isn't that two truths again?
<details><summary>Answer</summary>
No. They're two questions with two names. One is money, five minutes old, and will be closed. The other counts bills for the shelves, and shows no rupees. The trouble began when two different rules had the *same* name.
</details>

## Key takeaways

- Two numbers with one name are worse than one wrong number.
- The danger in two paths is the rule that's written twice. The copies move apart in silence.
- Keep raw data, and use the same code for new events and for old days.
- The day belongs to the event. Say when a day is open, and when it's closed.
- Each number needs one name, one rule and one person who owns it.
- Ask "what will you do differently?" before you pay for seconds.
- If all your data is in one database, a view and an owner are enough.

## What next?

The next client has one simple question, and nine very busy helpers: [Chapter 17 · Nine agents for one letter](#atl-c17).

For more depth, read these pages:

- [ETL, ELT and the medallion architecture](#de-elt-medallion): the three rooms in detail.
- [Delta Lake and streaming](#de-delta-streaming): safe tables, late events and watermarks.
- [Reading databases safely](#de-oltp-ingestion): CDC and its traps.
- [Warehouse architecture and tuning](#de-warehouse-showdown): when a warehouse is the better home.

Two questions for your team:

1. Which of our numbers has more than one rule, and how would we find out?
2. If a customer's event comes two days late, which day does it change?

All shapes and chapters are on the [map of the Atlas](#atl-story).

## Sources

- Jay Kreps, Questioning the Lambda Architecture (2014): https://www.oreilly.com/radar/questioning-the-lambda-architecture/
- Jimmy Lin, The Lambda and the Kappa (2017): https://cs.uwaterloo.ca/~jimmylin/publications/Lin_IEEE2017b.pdf
- Akidau and others, The Dataflow Model (event time, watermarks, late data): https://www.vldb.org/pvldb/vol8/p1792-Akidau.pdf
- Databricks, medallion lakehouse architecture (recommended, not required): https://docs.databricks.com/aws/en/lakehouse/medallion
- Microsoft Learn, watermarks in Structured Streaming: https://learn.microsoft.com/azure/databricks/structured-streaming/watermarks
- Data mesh principles, on Martin Fowler's site: https://martinfowler.com/articles/data-mesh-principles.html
- Open Data Contract Standard: https://bitol-io.github.io/open-data-contract-standard/latest/
- dbt, about MetricFlow and defining metrics once: https://docs.getdbt.com/docs/build/about-metricflow
