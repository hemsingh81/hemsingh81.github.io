---
title: Ch 8 · Maintenance, integrity and shutdowns
track: Oil and Gas Domain
date: 2026-12-24
summary: How plants keep old equipment healthy. Work orders, criticality, spare parts, corrosion and remaining life, planned shutdowns, reliability numbers, and why a good failure prediction is worth nothing when nobody can act on it.
---

"The pump is fine today," says James, the maintenance manager. "That's the problem with pumps. They're all fine until the day when they aren't."

After this page, you can decide what to repair, when, and with which parts. You can also tell a prediction that helps James from one that only looks clever.

## Learning objectives

After reading this page, you'll be able to:

- Follow a work order from the first notice to the closed job
- Tell a functional location from a piece of equipment
- Choose between preventive, condition-based and predictive maintenance
- Calculate availability, remaining life of a pipe and the backlog
- Judge a prediction model by precision, warning time and action
- Connect a warning to the maintenance system without creating noise

## In short

Maintenance has two jobs. It keeps machines **available**, and it keeps pressure **inside the metal**. The second job is called **integrity**. A stopped pump costs money. A pipe that became too thin can cost lives.

A prediction only has value if it comes early enough to act. So don't ask first "how good is the model?". Ask: **"How many days do we need to act, and does the warning give us these days?"** The answer sits in the store, in the work plan and in the calendar, not in the algorithm.

## The story

Monday, the weekly maintenance meeting at Date Palm. Nikhil, who builds AI models, has waited months for this moment.

"We have the first real one," says Nikhil. "Pump P-118A. The bearing will fail in about 21 days. It can be 10 days, it can be 35."

James, the maintenance manager, looks at the curve. The vibration goes up like a small hill. "Good work," says James. "I mean it. And P-118A is one of the two big pumps. All oil from Date Palm goes through them."

"So we repair it this week, and run on the other one," says Rohan.

"The other one," says James slowly, "is P-118B. It has been open on the workbench for six weeks. It waits for a bearing."

"Which bearing?" asks Arjun.

"The same one."

Nikhil's smile gets smaller. Kavita opens the maintenance system. "But look, there is one in the store. Stock: 1."

They walk over. The shelf has a label with the right number. Under the label there is a very clean, empty place.

"Somebody took it at night, a year ago," says the store keeper. "In a hurry. And nobody wrote it down."

"So the system never ordered a new one," says Kavita. "It still counts one."

"How long does a new one take?" asks Arjun.

"Ten weeks."

They all count. Ten weeks are 70 days. The model gives them 21. Perhaps 10.

"So," says James, "now we know the exact week in which we'll have a problem." (Numbers of the story.)

## Words you need

| Word | Simple meaning |
|---|---|
| Functional location | The place and its job: "main oil pump A at Date Palm" |
| Equipment | The real thing with a serial number that sits there today |
| Notification | A notice: something is wrong or needs work |
| Work order | The planned job with people, parts, hours and costs |
| Criticality | How bad it is when this item fails |
| Preventive maintenance | Work by time or running hours, before something breaks |
| Predictive maintenance | A forecast from data tells you when it will probably fail |
| Backlog | Approved work that isn't done yet, often shown in weeks |
| Integrity | The equipment holds its pressure and load safely |
| Remaining life | Years until a wall is too thin |
| Risk-based inspection | Check most where failure is likely and the result is bad |
| Turnaround | A planned stop of a plant for big work |
| MTBF and MTTR | Average time between failures, and average time to repair |

## How maintenance works

### The place and the thing

Think of a taxi company. "Night taxi at the station" is a job. The car that does it can change each week. If a car breaks down often, you want the history of the *car*. If each car at this job breaks down, something is wrong with the *job*. (A taxi drives to the workshop itself. A pump of three tonnes doesn't. There the comparison ends.)

A plant keeps both histories. P-118A is a **functional location**. The pump with serial number 70431 is **equipment**. When it goes to the workshop, another one comes to the same place.

Software often mixes them. Then a model learns from the history of a pump that isn't there anymore. **So each sensor value belongs to a place, and each repair belongs to a thing. The link between them has a start and an end date.**

### The life of a work order

Follow one job from the notice to the end, and look for the box where it can sit for months. Your maintenance system has other words for the same steps.

```mermaid
stateDiagram-v2
  [*] --> Notice: someone or something reports
  Notice --> Rejected: double or not needed
  Notice --> Planned: steps, hours and parts are clear
  Planned --> Waiting: part, permit or shutdown missing
  Waiting --> Ready
  Planned --> Ready: all there
  Ready --> Scheduled: day and team fixed
  Scheduled --> Working: permit is live
  Working --> Done: tested, tools gone
  Done --> Closed: findings and hours written
  Closed --> [*]
  Rejected --> [*]
```

- **Planning and scheduling are two jobs.** Planning says *what and how*. Scheduling says *when and who*.
- "Done" means that the pump runs. "Closed" means that somebody wrote what was broken. The second step is the one that people skip, and it's the one that your model needs.
- Before work starts, there is a [permit](#og-safety), and the isolation is proved. Long before that, many jobs get old in the box "Waiting". Nobody works in that box, so nobody complains there.

### Who comes first? Criticality

Not all equipment is equal. Banyan sorts by one question: what happens when it fails? The answer gives the class, and the class decides how much care it gets.

| Class | If it fails | Example | Treatment |
|---|---|---|---|
| A | Danger for people or environment, or a big production loss | Main oil pump, relief valve | Strong checks, part on the shelf |
| B | Some loss, or the standby is gone | Second cooling fan | Regular checks |
| C | Little effect | Lamp in the store | Repair it when it breaks |

"Repair it when it breaks" is a right decision for class C. If a team wants to predict everything, ask them about the lamp.

### Five ways to maintain

"So my models replace all this?" asks Nikhil.

"They're one row of five," says James. "You don't need a forecast for the lamp. And a relief valve gives you no curve at all. It sits still for years, and one day it must open. So you test it."

Read the last column first. Each way has its own weak point.

| Way | How you decide | Good when | Weak when |
|---|---|---|---|
| Run to failure | It broke | Cheap, no danger | Failure stops the plant |
| Time-based | Each 6 months or 8,000 hours | Wear follows time | You open healthy machines, and opening can cause faults |
| Condition-based | A measured value passes a limit | A sign appears early enough | Nobody looks at the values |
| Predictive | A model gives a time or a chance | Enough data and enough warning time | Rare failures, changed operation |
| Function test | You test a hidden protection | Relief valves, standby pumps, trips | The test is overdue |

The last row is easy to forget. A standby pump that never runs can be broken for months, and nobody knows. No model finds that without a test.

### Is there enough time?

Many failures give a sign first: more vibration, warmer oil, small metal parts in the oil. The time between the first clear sign and the failure is often called the **P-F interval**. This time is all you have.

**Warning time − time to act = your margin.** Time to act means: find the reason, plan, get the part, get the permit and repair.

Say the first sign comes 40 days before the failure, and you need 22 days to act. The margin is 18 days, and everybody sleeps well. Now the part alone takes 60 days. The margin is below zero, and the best model in the world only tells you the date of the problem.

## Numbers for reliability

### Availability

Take one pump over a year of 8,760 hours. It failed three times. The repairs took 120 hours together.

- Running hours: 8,760 − 120 = 8,640
- **MTBF** = 8,640 ÷ 3 = 2,880 hours
- **MTTR** = 120 ÷ 3 = 40 hours
- **Availability** = 2,880 ÷ (2,880 + 40) = **98.6%**

Now add the real life of P-118B: six weeks of waiting for a part. That's 1,008 hours more. Availability falls to (8,760 − 1,128) ÷ 8,760 = **87.1%**. The hands of the mechanics needed only 40 hours for each repair. The part needed six weeks.

So ask for each MTTR: does it include waiting? Many reports show only the active repair time, and the biggest loss is invisible. The standard ISO 14224 gives common words for equipment, failures and times, so that people compare the same thing.

### Two pumps are not two chances

If one pump is down 1.37% of the time, two independent pumps are down together only 0.0137 × 0.0137 = 0.019% of the time. That gives 99.98%. A beautiful number.

But P-118A and P-118B have the same design, the same oil, the same operators and the same missing bearing. Their failures are connected. This is called a **common cause**. In architecture you know it: two servers in one rack aren't two chances.

> **Mini-challenge:** a report says "MTTR went down from 40 to 25 hours". At the same time, the plant was down longer than last year. How can both be true?

<details><summary>Answer</summary>

There can be more failures, each with a shorter repair. Or the report counts only active repair time, while waiting for parts or permits grew. Ask for three numbers: number of failures, active repair time and total time down.

</details>

### Backlog

A list of 900 open jobs says little. Hours say more. Date Palm and Lagoon together have 5,400 hours of ready work. 30 mechanics work 40 hours a week, and about 75% of it is time for planned jobs. So 30 × 40 × 0.75 = 900 hours a week, and the backlog is 5,400 ÷ 900 = **6 weeks**.

Is that bad? Not by itself. No backlog at all means too many people, or work that nobody reports. What matters is the trend, and the age of the class A jobs. Show **overdue safety-critical work** on its own line. An average hides it.

## Integrity: keeping the pressure inside

Steel gets thinner. Acid water, salt air, sand and CO2 eat it from inside or outside. One nasty kind sits under the insulation, where nobody sees it.

Inspectors measure the wall with ultrasound at fixed points, again and again. Here is one point on a gas line at Lagoon, over 12 years.

| Year | Wall |
|---|---|
| 2014 | 12.6 mm |
| 2024 | 10.2 mm |
| 2026 | 9.6 mm |
| Smallest allowed wall | 7.2 mm |

How long can this pipe stay? Rohan is quick. "It lost 3 millimetres in 12 years. That's 0.25 a year. So we have more than nine years."

"And in the last two years?" asks James.

Rohan looks again. "0.6 millimetres. That's 0.30 a year. It got faster."

"Then which speed do you trust?" Here is the full sum:

1. **Long-term rate:** (12.6 − 9.6) ÷ 12 years = 0.25 mm a year.
2. **Short-term rate:** (10.2 − 9.6) ÷ 2 years = 0.30 mm a year.
3. Take the rate that gives the shorter life. Here it's 0.30.
4. **Remaining life:** (9.6 − 7.2) ÷ 0.30 = **8 years**.
5. A common rule: measure again after at most half of it, so in **4 years**. Codes also set a highest interval.

Why did it get faster? That's a question for an engineer: did the gas change, or the temperature? A program can calculate the 8 years. It doesn't know why.

**Risk-based inspection** decides where to look first. For each part, you combine two things: how likely is a failure, and how bad is it? For example, a water pipe behind the store and a gas pipe near the control room lose the same metal. They don't get the same number of visits.

| | Small result | Big result |
|---|---|---|
| Unlikely | Look rarely | Look regularly, watch for changes |
| Likely | Plan a repair | Look now, reduce the pressure, or replace |

> **Limit:** a real integrity decision needs a qualified inspector and the code that applies at your site, for example API 570 for pipes in a plant and API 580 for the risk method. Your software collects, calculates and reminds. It doesn't say "safe".

Three traps in thickness data:

- **The wall grows.** 9.6 mm, then 9.9 mm. Steel doesn't grow. Someone measured another place, or the device was wrong. Don't delete it. Flag it and measure again.
- **A replaced pipe keeps its old history.** The wall jumps back to 12.6, and the rate gets negative. The new piece needs a new start.
- **A calm average.** The average wall is fine, but the hole comes at the thinnest point. Look at the minimum.

## Turnarounds: the big planned stop

Some work is only possible when the plant is empty and cold. So every few years, a plant stops for a **turnaround**, also called shutdown. Lagoon stops for 28 days next year. Then more people are on site than in the rest of the year, and each day without gas costs money.

A turnaround is a project with one hard rule: the date is fixed long before. These are the usual steps:

1. Collect the work. Ask for each job: *can it be done while the plant runs?* If yes, it doesn't belong here.
2. **Freeze the scope** many months before. After this day, a new job needs an approval.
3. Order parts with long delivery times. Prepare isolations, scaffolds and permits.
4. Stop, empty, clean, open.
5. Find surprises. Behind a cover, the damage is often bigger than expected. So plan hours for it.
6. Close, test, start again. This is a small [completions project](#og-completions) with its own check sheets.

Lagoon's list had 1,420 jobs at the freeze. In the next months, people asked for 118 more. That's 8.3%. James accepted 41 and moved 77 to normal weeks. The question was always the same: "What happens if we wait until the next stop?" For new paint in the canteen, the answer was: nothing.

### The critical path

The **critical path** is the longest chain of jobs that depend on each other. It decides the length of the stop. Jobs next to it have free time, called **float**.

> **Mini-challenge:** the stop takes 28 days. Cleaning a tank takes 6 days in place of 4. This job has 5 days of float. How many days later does the plant start? And what if you hear of the delay on the day when the float is already used up?

<details><summary>Answer</summary>

In the first case, not later: 2 days are less than 5 days of float. If the float is already used, the start moves by 2 days. So a good plan shows the remaining float each day, and not only "late" or "not late".

</details>

## The data behind it

Maintenance data is old, important and written by tired people. The last column shows where it goes wrong.

| Entity | Holds | Watch out for |
|---|---|---|
| Functional location | Place in a tree: site, unit, system, pump place | The tree is different in each system |
| Equipment | Maker, model, serial number | Moves between places |
| Notification and work order | Text, codes, dates, hours, parts | "Pump repaired" as the only finding |
| Bill of materials | Which part fits which equipment | Missing for old machines |
| Stock | Part, number, place, reserved | The book says 1, the shelf says 0 |
| Measurement | Point, value, unit, device | Limits change over time |
| Task list | The standard steps for a job | Copied, never improved |

**Free text is the treasure and the problem.** One mechanic writes "brg noisy, chngd". Another one writes "bearing replaced due to vibration". Codes for failure modes help, but people take the first code in the list. If 40% of all failures have code 01, you found a habit and not a fact. A language model can suggest a code from the text. The mechanic confirms it with one tap.

This query answers the question of the story. For each warning it compares the days that are left with the days that are needed.

```sql
SELECT w.equipment_id, w.days_left_low,
       CASE WHEN COALESCE(s.counted - s.reserved, 0) > 0 THEN 0
            ELSE p.lead_time_days END + j.repair_days AS days_needed
FROM warning w
LEFT JOIN part p ON p.id = w.part_id
LEFT JOIN stock s ON s.part_id = w.part_id
LEFT JOIN job_plan j ON j.equipment_id = w.equipment_id
WHERE w.status = 'open'
ORDER BY w.days_left_low;
```

With three open warnings, the result is:

```text
equipment_id  days_left_low  days_needed
P-118A                   10           74
P-207                    30            1
C-04                     40           23
```

- P-118A has a problem today, although it still runs well. It needs 70 days for the part, 3 for the repair and 1 for the test.
- C-04 looks calm, but its only part is reserved for another job. The order must go out within 17 days.
- The query uses the **low** end of the forecast. For a class A machine, the average isn't careful enough.
- `counted` is the number from the last real count. `reserved` shows parts that belong to another job.
- `LEFT JOIN` keeps warnings without a part or a job plan in the list. An empty `days_needed` means that nobody knows it yet.

## Build it

Follow the data from the sensor down to the repair. Then find the one arrow that goes back up.

```mermaid
flowchart TB
  A["Historian copy<br/>vibration, flow, temperature"] --> B["Rules and models<br/>limits first, then forecast"]
  B --> C["Warning service<br/>one warning per problem"]
  D["Maintenance system<br/>equipment, plans, stock"] --> C
  C --> E["Reliability engineer<br/>checks and decides"]
  E --> F["Notification in the<br/>maintenance system"]
  F --> G["Plan, part, permit, repair"]
  G --> H["Finding: what was<br/>really broken?"]
  H --> B
```

- The **maintenance system stays the master** for equipment, jobs and parts. Your service never keeps its own second list of work orders.
- The model writes a **notification**, not a work order. A person decides if it becomes work.
- The last arrow is the most valuable one. Without the finding, the model never learns if it was right.

### Start with simple rules

Before a model, build limits, trends and a physical check. "Vibration above the limit for 30 minutes, while the pump runs at normal flow" finds a lot. It also has a big advantage: James can explain it to a mechanic.

Use a model when many signals matter together, or when the limit moves with the operation. In [control systems](#og-ot), a pump shook only at low flow. A model without the flow would warn each night.

### How good must a model be?

Nikhil's first version ran on one year of old data from 320 pumps. Which row would you show to James?

| | Number |
|---|---|
| Warnings | 60 |
| Of these, a real damage was found | 18 |
| Real failures in this year | 24 |
| Real ones with enough time to act | 11 |

- **Precision:** 18 ÷ 60 = 30%. Seven of ten checks find nothing.
- **Recall:** 18 ÷ 24 = 75% of the failures had a warning.
- **Useful recall:** 11 ÷ 24 = **46%**. Only here, part and people were possible before the failure.

"75%!" says Nikhil. "We saw three of four failures."

"And in how many could I still do something?" asks James.

"Eleven of 24."

"Then that's my number. The rest is an exact report about a broken pump."

You can improve James's number in two ways: a longer warning, or a shorter way to act. The second one is often cheaper. A bearing on the shelf needs no better algorithm.

Is 30% precision bad? A check takes 6 hours. 42 warnings without damage cost 252 hours in a year. For a class A pump, that's fine. For a fan with a standby, it isn't. So the limit depends on the class, and people from the plant set it. How to build a fair test set is in [golden datasets](#llmops-golden-datasets).

### One warning, with a next step

This Python function turns a forecast into a message that a planner can use.

```python
def next_step(days_left_low, days_needed, has_standby):
    margin = days_left_low - days_needed
    if margin >= 14:
        return "Plan it in the normal schedule"
    if margin >= 0:
        return "Plan it this week, reserve the part today"
    if has_standby:
        return "Too late for the normal way: test the standby, find a part faster"
    return "Too late for the normal way: call the maintenance manager today"
```

For P-118A, the margin is 10 − 74 = −64 days, and the standby is out. So the last line is right. The values 14 and 0 come from James, not from the code team. Store them as settings, by class.

### Decisions and when the other option is better

None of these answers is right for every plant. So read the right column too.

| Decision | Good default | The other option is better when |
|---|---|---|
| Where models run | Cloud, once an hour | At the edge, when a machine can fail in minutes or the link is weak |
| Buy or build | The maker's or a ready product for common machines | Own model for special equipment with your own long history |
| Write to the maintenance system | Notification, after a person's yes | Automatic, for simple counters such as running hours |
| Parts | Keep long-delivery parts of class A | A shared part with a sister plant, or a contract with the maker |

How many parts are enough? Banyan has six pumps that use this bearing, and together they need about 4 a year. In 70 days, that's 4 × 70 ÷ 365 = 0.77 on average. If failures come independently, one part on the shelf covers the time in about 82% of cases, and two parts in about 96%. With this sum, James can explain why "one is enough" was a risk.

**What to log and test.** Log each warning, who decided what, and the finding. Watch the share of warnings without an answer after 48 hours. Send the same warning twice and check that only one notification appears. Test a pump swap, a part with stock 1 and shelf 0, and a week without sensor data. Silence isn't health.

## A worked example

Monday, ten o'clock. James draws a line with 35 days on the board. If P-118A fails while B is open, Date Palm can only send oil with a small old pump. Production falls from 30,000 to 12,000 barrels a day. The loss is **18,000 barrels a day**.

They collect the options. "Ready" means that one pump is repaired and tested.

| Option | Part arrives | Ready | Fits the forecast of 10 to 35 days? |
|---|---|---|---|
| Normal order | Day 70 | Day 74 | No |
| Express order at a high price | Day 12 | Day 16 | Perhaps. Not if it fails early |
| Borrow the bearing from Bay Refinery, which has the same type of pump | Day 4 | Day 8 | Yes |

Repair takes three days, and the test run takes one. Now comes the question that Rohan asks, and it's a good one: "The sick pump is A. Why don't we repair A first?"

"Because to repair A, we must stop it," says James. "And B is open. So first we make B healthy with the borrowed part. Then we can stop A without fear."

The plan has four parts:

1. Borrow the bearing. An engineer checks that type and certificate are really the same.
2. Order the express part today as well, for A. Order a normal one too, to give back to Bay Refinery.
3. Run A at 5% less flow until day 8. That's 1,500 barrels a day less, or 12,000 in total. The tanks at Date Palm can hold them.
4. Measure the vibration by hand every day, and write down when A must stop at once.

**What happened.** The bearing came on day 4. On day 8, pump B passed its test and took over. On day 9 they opened A. The bearing had clear damage, and there was metal in the oil. The model was right.

The express part came on day 12, and A was ready on day 16. No barrel was lost, and the 12,000 barrels in the tanks went out later. If A had failed on day 10, with the express order only, the pumps would have been down until day 16. That's 6 × 18,000 = 108,000 barrels.

Nikhil gets applause. Then Nikhil does something smart and asks the store keeper to speak. The store has counted 200 critical parts. **23 of them were not as in the system.** That's 11.5%.

So the next project isn't a better model. It's a count of critical parts each month, a scanner at the door for the night, and a "time to act" next to each warning.

**What James doesn't celebrate yet.** Between day 8 and day 16, B ran without a standby. Bay Refinery had no part until the normal order came on day 70. Nobody knows yet why both pumps had the same damage. The first idea is the alignment after a repair of the base. And John now asks the model about everything, also about the lamp in the store.

## What goes wrong

The first two rows come straight from the story. The others belong to the same kind of Monday.

| Mistake | What you see | What to do |
|---|---|---|
| Model first, action later | Right warnings, same failures | Compare days left with days needed |
| Stock in the system isn't on the shelf | "We had one" | Count critical parts, book also at night |
| Place and equipment mixed | A new pump gets the old history | Link with start and end date |
| Work orders closed without a finding | No learning, no training data | Two fields that take 30 seconds, and feedback to the mechanic |
| Standby never tested | It doesn't start when you need it | Planned change-over and function test |
| Only the average is shown | Overdue safety work disappears | Own line for class A and safety |
| Scope of the shutdown stays open | Late parts, longer stop | Freeze, approval, and the question "what if we wait?" |
| One model limit for all machines | Too many warnings, nobody reads | Limits by class, set by the plant |

## Say it in an interview

**1. "How would you start with predictive maintenance?"**

> "I start with the action, not with the model. I ask which failures cost the most, and how many days people need to act: planning, part, permit, repair. Then I look for a signal that comes earlier than that. Often a simple limit or a trend already helps. I connect the result to the maintenance system as a notification, and a person decides. From the first day I collect what the mechanic really found. I measure precision, recall and one more thing: the share of failures where the warning came early enough. That last number decides the value."

Put your own example here: a forecast or alert where the action behind it was missing.

**2. "What makes maintenance data difficult?"**

> "Three things. First, the place and the machine are mixed. The sensor belongs to the place, but the repair belongs to the machine, and machines move. Second, the text is short and the codes are not reliable. Third, the reality on the shelf or in the field is different from the system. So I model the link with dates, I keep the original text, and I use a language model only to suggest codes. A person confirms. And I ask for a real count of critical parts before I build a dashboard on top of the stock."

Put your own example here: master data that looked right and was wrong in the real world.

**3. "How do you explain remaining life and risk-based inspection?"**

> "A pipe loses wall thickness over the years. You measure it several times and get a speed of loss. Remaining wall above the minimum, divided by the speed, gives the remaining life. For example 2.4 millimetres with 0.3 a year is 8 years, and you check again after at most half of that. Risk-based inspection adds the second question: how bad would a leak be here? So you look more often where a failure is likely and serious. The software calculates and reminds. The decision belongs to a qualified inspector."

Put your own example here: a place where you spent effort by risk and not equally everywhere.

## Check your understanding

**1. A pump ran 5,840 hours, failed twice and was down for 160 hours in total. What are MTBF, MTTR and availability?**

<details><summary>Answer</summary>

MTBF = 5,840 ÷ 2 = 2,920 hours. MTTR = 160 ÷ 2 = 80 hours. Availability = 5,840 ÷ 6,000 = 97.3%.

</details>

**2. The wall was 8.0 mm four years ago and is 7.2 mm today. The minimum is 6.0 mm. What is the remaining life, and when do you measure again?**

<details><summary>Answer</summary>

The rate is 0.8 ÷ 4 = 0.2 mm a year. The remaining life is 1.2 ÷ 0.2 = 6 years. By the half-life rule, measure again within 3 years, or earlier if your code says so.

</details>

**3. Why did James repair pump B first, although A was the sick one?**

<details><summary>Answer</summary>

Because A was the only running pump. With B healthy, A could be stopped without a loss of production.

</details>

**4. A model has a recall of 90%. Why can it still be useless?**

<details><summary>Answer</summary>

Because the warnings may come too late. If the warning comes 3 days before the failure and the part takes 70 days, nobody can use it. Count only the failures with enough time to act.

</details>

**5. Why should the model create a notification and not a work order?**

<details><summary>Answer</summary>

A work order takes people, parts and time from other jobs. A person should compare the warning with the plan, the risk and the state of the plant. It also keeps false warnings out of the schedule.

</details>

## Key takeaways

- Separate the **place** from the **thing**, and link them with dates.
- **Warning time minus time to act** decides the value of a prediction.
- MTTR without waiting time hides the biggest loss.
- Two equal pumps can fail for **one common reason**.
- Remaining life is a simple division. The decision after it needs an expert.
- The best next step after a good model is often a **counted part on the shelf** and an honest finding in the work order.

## What next?

The pumps run again, and the oil leaves Date Palm. On its way to the ship, some of it seems to disappear: [pipelines, terminals and custody transfer](#og-pipelines).

Also useful:

- [The alarm that rang four thousand times](#lock-c10): what too many warnings do to people
- [The outbox](#messaging-outbox): how one warning becomes exactly one notification
- [Measure performance without harm](#dl-measures): numbers that people don't have to play with

Questions for your own team:

- Which of our alerts has no owner, no part and no next step?
- Which two "independent" things in our system would fail for the same reason?

## Sources

- AFNOR, [ISO 14224, reliability and maintenance data for equipment](https://www.boutique.afnor.org/en-gb/standard/iso-142242016/petroleum-petrochemical-and-natural-gas-industries-collection-and-exchange-/xs025734/125171), 2016: common terms for equipment, failures and maintenance
- IntechOpen, Selvik and Ford, [Down time terms](https://www.intechopen.com/chapters/57477), 2017: active repair time and waiting are different parts of the down time
- Project Materials, [What is API 570?](https://blog.projectmaterials.com/quick-answers/epc/what-is-api-570/), read in December 2026: remaining life formula, choice of the corrosion rate, link to risk-based inspection
- US Nuclear Regulatory Commission, [public hearing exhibit with API 570, edition of 1998](https://www.nrc.gov/docs/ML1233/ML12339A557.pdf): measure again after at most half of the remaining life, or at the highest interval, whichever is shorter
- API 570 and API 580 are paid codes, and newer editions exist. This page explains only the ideas. Use the edition that applies at your site
- The pumps, warnings, walls and shutdown numbers are from the story. The formulas are general practice.
