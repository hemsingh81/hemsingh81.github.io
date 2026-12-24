---
title: Ch 6 · One estimate from start to end
track: Winning the work
date: 2026-12-24
summary: The complete estimate for Lakeview Water, with all numbers. From the list of parts to ranges, a simulation, risks, team and calendar, and then what really happened after six months.
---

Take ten seconds and guess. A project has 16 parts. For each part, experienced people tell you the most likely number of days, and you add them up. How many of 100 such projects finish within this sum? Keep your guess until the end of the story. After this page, you can turn a list of parts into a range, a reserve and a date that you dare to sign.

The page is long, because it shows every number. For a first reading, take steps 1, 2 and 4 and the worked example.

## Learning objectives

After reading this page, you'll be able to:

- Split a request into parts that you can estimate
- Calculate an expected effort from three numbers for each part
- Run a small simulation and read the result
- Put a visible reserve next to named risks
- Turn person-days into a team and a calendar
- Compare the estimate with reality and learn from the gap

## In short

Lakeview Water wants a customer portal and work orders for its field teams. We split the work into 16 parts. The "likely" numbers add up to **1,000 person-days**. The formula for three numbers gives **1,076**. A simulation with linked parts and five risks says: half of all runs need more than **1,124**, and 8 of 10 runs stay below about **1,200**.

So we **plan with 1,076** and **offer with 1,200**. The 124 days between them are a visible reserve. The team works about ten months, and we promise eleven. After six months one part has cost much more than planned, and the total is still inside the offer.

## The story

The meeting room in Jaipur has one long wall. On Thursday evening it is full of paper notes. Answers to Lakeview Water's RFP are due in three weeks.

Anjali puts the last note on the wall and adds the numbers on a phone. Then Anjali starts to laugh. "One thousand. Exactly one thousand person-days."

"I love it," says Sandeep, head of sales. "That's easy to remember. Can I write it into the offer?"

"What does the thousand mean?" asks Arjun.

"The sum of what everybody thinks is likely," says Anjali.

"Then what's the chance that we need more?"

Nobody answers. Mohan, the project manager, looks at the wall. Then Mohan points to a note in the middle: *Interface to the old billing system, 75 days*. "Who has seen this system?"

"I read the documents," says Anjali. "They are from 2009."

"So we have a likely number for something that nobody has seen."

Sandeep sits down. "The city has a fixed budget. If you make the number bigger because you're afraid, we lose."

"I'm not asking for a bigger number," says Arjun. "I want to know how sure the thousand is. Then you and Rajesh can decide how much risk we buy."

Arjun opens the laptop. Two hours later they have an answer. The chance to finish the work with 1,000 days is about **7 in 100**. (Numbers of the story, calculated with the script on this page.)

## Words you need

| Word | Simple meaning |
|---|---|
| Expected value | The average result if you could do the job many times |
| Standard deviation | A measure of how far results usually are from the average |
| P50 | Half of the runs stay at or below this number |
| P80 | 80 of 100 runs stay at or below this number |
| Reserve | Days for risks, shown openly in the plan |
| Full-time share | 0.5 means half of a person's working time |
| Extra care | The first weeks after go-live with the full team near |

## Key takeaways

- The sum of likely numbers is **not a safe number**. Here it had a chance of 7%.
- Count the "invisible" parts: design, tests, data, go-live, leading the project.
- Parts go wrong **together**. A formula that ignores this gives a range that is too narrow.
- Plan with the middle, promise with the P80, and show the difference as a **reserve**.
- After the project starts, compare each part. The total can be fine while one part is far off.

## Step 1: Fix what is in and what is out

Lakeview Water is a city water company with about 90,000 households. Its RFP asks for two things: a customer portal and work orders for field teams. The old billing system stays.

Divya makes the list. "Phones for the field teams?" asks Sandeep. "They didn't ask for phones. Why do you write it down?"

"Because in month 8 somebody will ask where they are," says Divya.

What isn't clear becomes a question to the city or a written assumption.

| In the estimate | Not in the estimate |
|---|---|
| Sign-in, bills, payments, outage messages, moving house | Changes inside the billing system |
| Work orders in the office and on a phone or tablet | Phones and tablets for the field teams |
| Move of open work orders, assets and contacts | Old data from before the last five years |
| Training, go-live, six weeks of extra care | Running the service after that (its own price) |

Three assumptions matter most for the number:

- **A1:** the city names one product owner, who answers questions in three working days.
- **A2:** the data to move comes from one source, in one format.
- **A3:** the city gives us a usable test copy of the billing system by the end of month 1.

Remember A3. It comes back.

> **Limit:** in a public tender you often can't talk to the client. Lakeview allows questions only in writing. So more things stay open than in a private bid, and the ranges must be wider.

## Step 2: Three numbers for each part

The people who know the work estimate it: developers for the portal, a tester for the tests. The rule for "high" is: *it would surprise me if it took longer than this.*

The expected value is (low + 4 × likely + high) ÷ 6. The last column is the spread, (high − low) ÷ 6. All numbers are person-days.

"I said 75 for the billing interface," says Anjali. "Why does your column say 87.5?"

"Because you can win 25 days there, but lose 100," says Arjun. "The formula sees both sides."

| # | Part | Low | Likely | High | Expected | Spread |
|---|---|---|---|---|---|---|
| 1 | Discovery, backlog, solution design | 45 | 60 | 95 | 63.3 | 8.3 |
| 2 | Screen design and accessibility | 35 | 45 | 70 | 47.5 | 5.8 |
| 3 | Sign-in and customer accounts | 25 | 35 | 60 | 37.5 | 5.8 |
| 4 | Bills: view, history, PDF | 25 | 35 | 55 | 36.7 | 5.0 |
| 5 | Payments | 30 | 45 | 85 | 49.2 | 9.2 |
| 6 | Outage messages | 20 | 30 | 50 | 31.7 | 5.0 |
| 7 | Moving house | 35 | 50 | 95 | 55.0 | 10.0 |
| 8 | Work orders: office screens | 45 | 60 | 100 | 64.2 | 9.2 |
| 9 | Field app that works without a network | 60 | 85 | 160 | 93.3 | 16.7 |
| 10 | Interface to the old billing system | 50 | 75 | 175 | 87.5 | 20.8 |
| 11 | Other interfaces: payment, messages, map | 35 | 50 | 90 | 54.2 | 9.2 |
| 12 | Data move: work orders, assets, contacts | 30 | 50 | 115 | 57.5 | 14.2 |
| 13 | Platform, security, monitoring | 40 | 55 | 85 | 57.5 | 7.5 |
| 14 | System, performance and acceptance tests | 80 | 105 | 170 | 111.7 | 15.0 |
| 15 | Training, go-live, six weeks of extra care | 45 | 60 | 95 | 63.3 | 8.3 |
| 16 | Project lead, product owner, reporting | 140 | 160 | 215 | 165.8 | 12.5 |
| | **Sum** | 740 | **1,000** | 1,715 | **1,076** | |

Read the table like this:

- The functions that the client can see (3 to 9) are only 368 of 1,076 days, about a third.
- Parts 9, 10, 12 and 14 have the widest ranges. Here your questions are worth the most. For example, one look into the billing system can tell you if part 10 is nearer to 50 or to 175.
- 740 and 1,715 are not a useful range. All parts would have to be perfect, or terrible, at once.

> **Mini-challenge:** Sandeep sees part 16 and says: "166 days for people who don't build anything? Cut it in half." What do you answer?

<details><summary>Answer</summary>

Explain what the days are: for ten months, about half a project manager and 40% of a product owner. Without them, nobody answers questions and developers wait. The honest way to save is a shorter calendar or fewer reports, agreed with the city.

</details>

## Step 3: From the sum to a range

How far can the total be from 1,076? The simple way is to add the spreads. You can't add them directly. You square each one, add the squares and take the root:

- The root of all squares together is **44 days**.
- So the simple range is 1,076 ± 44, from 1,032 to 1,120.

That is too good to be true. The formula expects that the parts are independent. In real life, they share the same bad weeks. For example, the city's product owner goes on a long holiday. Then payments, moving house and the tests all wait at the same time.

### The simulation

"You let a computer throw dice about our project?" asks Mohan.

"20,000 times," says Arjun. "We can only play it once, so I'd like to see the other endings first."

One round of the game goes like this:

```mermaid
flowchart TB
  A["Take one part"] --> B{"Linked in this run?<br/>4 of 10 times yes"}
  B -->|"Yes"| C["Use the shared luck<br/>of the whole project"]
  B -->|"No"| D["Use its own luck"]
  C --> E["Add the days"]
  D --> E
  E --> F{"All 16 parts done?"}
  F -->|"No"| A
  F -->|"Yes"| G["Throw the dice for 5 risks<br/>and add their days"]
  G --> H["Write down the total"]
  H --> I["After 20,000 runs:<br/>sort and read P50, P80, P90"]
```

- "Shared luck" is one random number for the whole project. So good and bad parts come together.
- The value 4 of 10 is a **judgement**, not a law. Try other values and see how the result moves.

You can skip the script and still understand the result. If you want to play with your own numbers, open it here. It needs only Python.

<details><summary>Show the complete script</summary>

```python
import random
parts = [(45,60,95),(35,45,70),(25,35,60),(25,35,55),(30,45,85),(20,30,50),
         (35,50,95),(45,60,100),(60,85,160),(50,75,175),(35,50,90),(30,50,115),
         (40,55,85),(80,105,170),(45,60,95),(140,160,215)]
risks = [(.30,30,50,90),(.40,15,30,60),(.35,15,25,50),(.25,10,20,35),(.20,15,30,55)]

def results(a, m, b, n=20001):            # many possible results for one part, sorted
    r = random.Random(7)
    k, l = 1 + 4*(m-a)/(b-a), 1 + 4*(b-m)/(b-a)
    return sorted(a + (b-a)*r.betavariate(k, l) for _ in range(n))

P = [results(*p) for p in parts]
R = [results(*x[1:]) for x in risks]

def play(link, with_risks, n=20000):
    r, totals = random.Random(42), []
    for _ in range(n):
        shared = r.random()               # good or bad luck of the whole project
        total = 0
        for p in P:
            luck = shared if r.random() < link else r.random()
            total += p[int(luck*20000)]
        if with_risks:
            for risk, res in zip(risks, R):
                if r.random() < risk[0]: total += res[int(r.random()*20000)]
        totals.append(total)
    totals.sort()
    return [round(totals[int(x*n)]) for x in (.5, .8, .9)]

print("parts alone      ", play(0, False))   # [1077, 1117, 1139]
print("parts linked     ", play(.4, False))  # [1072, 1145, 1186]
print("linked and risks ", play(.4, True))   # [1124, 1204, 1247]
```

</details>

Each line at the end prints three numbers: P50, P80 and P90. You'll find them again in the table of step 4.

## Step 4: Add the risks by name

A range covers normal ups and downs. A **risk** is an event: it happens or it doesn't. For example, a slow week of a developer belongs in the range. A developer who leaves is a risk. Don't hide risks in the "high" numbers, or you count them twice.

The team names five. The days are again low, likely and high.

| Risk | Chance | Extra days | Weighted days | What we do now |
|---|---|---|---|---|
| Billing system has no usable test copy | 30% | 30 / 50 / 90 | 16.0 | Assumption A3, written question to the city |
| Answers and approvals come late | 40% | 15 / 30 / 60 | 13.0 | Assumption A1, a weekly decision hour |
| Old data needs a second clean-up | 35% | 15 / 25 / 50 | 9.6 | Ask for a data sample in month 1 |
| A key person leaves | 25% | 10 / 20 / 35 | 5.2 | Two people know each main part |
| Security or accessibility test finds big rework | 20% | 15 / 30 / 55 | 6.3 | Early small tests, from month 3 |
| **Sum** | | | **50** | |

"Weighted" means chance × expected extra days. The sum of 50 is only an average. That's why the simulation throws the dice for each risk.

Now read the P80 column from top to bottom. Each line adds a piece of reality, and together they cost 87 days.

| Way to calculate | P50 | P80 | P90 |
|---|---|---|---|
| Parts alone, independent | 1,077 | 1,117 | 1,139 |
| Parts linked | 1,072 | 1,145 | 1,186 |
| Parts linked, with risks | **1,124** | **1,204** | 1,247 |

In the last row, only 7% of the runs need 1,000 days or less. And 29% need 1,076 or less.

**The second method.** One method is never enough, as [the chapter on methods](#win-estimate) explains. Arjun takes ten finished projects of similar size. The middle one needed 1.08 times its estimate, and eight of ten stayed at 1.14 or below. For Lakeview that gives 1,162 and 1,227 days. That is close, and a little higher. So nobody lowers the numbers.

**The decision.** They plan the work with **1,076** days. They offer with **1,200**, close to the P80. The reserve is 1,200 − 1,076 = **124 days**. That is 11.5% on top of the plan.

"So the city pays 124 days for our bad dreams?" asks Sandeep.

"For parts that go wrong together, and for five risks with a name," says Arjun. "Without the reserve, we'd have enough days in 29 of 100 cases."

> **Limit:** a simulation only knows what you typed in. It doesn't know the part that everybody forgot. Say "about 1,200", never "1,204".

> **Mini-challenge:** Rajesh, the CEO, asks: "Why not offer with the P50 of 1,124? We'd be cheaper." What does Rajesh need to know?

<details><summary>Answer</summary>

With 1,124 days, every second project like this one would need more than we offered. With a fixed price, we pay those extra days. Rajesh can still decide to take that risk, and then it should be written down. The estimate stays the same.

</details>

## Step 5: From days to a team and a calendar

A month has about 21 or 22 weekdays. Minus holidays, leave, illness and training, NeemTree plans with **18 productive days**. So 1,076 ÷ 18 is about 60 person-months.

This is the plan of the final offer. Two things changed on the way to it, but the sum of days stayed the same. The team got fewer senior days ([Chapter 7](#win-pricing)). And moving house went from the first release to the second ([Chapter 10](#win-orals)).

"The city is in a hurry," says Sandeep. "Why not 20 people for three months?"

"Because most of them would wait for the billing interface," says Mohan. "You can send ten painters. The wall must still be there first."

This is the longest chain of parts that wait for each other:

```mermaid
flowchart TB
  A["Discovery and design<br/>1.5 months"] --> B["Billing interface<br/>2.5 months"]
  B --> C["Test and go-live 1: portal<br/>1 month"]
  C --> D["Field app, moving house, data trials<br/>2 months still open"]
  D --> E["Acceptance and go-live 2<br/>1.5 months"]
  E --> F["Extra care<br/>1.5 months"]
  A --> G["Office screens for work orders"]
  G --> D
```

The chain takes 1.5 + 2.5 + 1 + 2 + 1.5 + 1.5 = **10 months**. More people don't make it much shorter. So the average team is 60 ÷ 10 = 6 people.

### The team plan

Sandeep puts a finger on the row of the developers. "Zero in month 1? Are they on holiday?"

"They're on another project," says Mohan. "Here they'd have nothing to build yet."

Each number is a full-time share for a month (M). For example, 0.5 is half a person. M4–5 and M6–7 are two months each.

| Role | M1 | M2 | M3 | M4–5 | M6–7 | M8 | M9 | M10 | Days |
|---|---|---|---|---|---|---|---|---|---|
| Architect | 1 | 1 | 0.5 | 0.5 | 0.5 | 0.5 | 0.5 | 0.25 | 103.5 |
| Project lead | 0.5 | 0.5 | 0.5 | 0.5 | 0.5 | 0.5 | 0.5 | 0.5 | 90 |
| Product owner | 0.75 | 0.75 | 0.5 | 0.5 | 0.5 | 0.5 | 0.5 | 0.25 | 94.5 |
| Designer | 1 | 1 | 0.5 | 0.25 | 0 | 0 | 0 | 0 | 54 |
| Senior developers | 0.5 | 1 | 1.75 | 2 | 2 | 1.5 | 0.75 | 0.5 | 252 |
| Developers | 0 | 1 | 1.5 | 2 | 2 | 1 | 0.5 | 0 | 216 |
| Data specialist | 0 | 0.5 | 0.25 | 0.5 | 0.5 | 0.5 | 0.25 | 0 | 63 |
| Testers | 0 | 0.25 | 0.75 | 1 | 1 | 1.25 | 1.25 | 0.5 | 144 |
| Operations | 0.25 | 0.5 | 0.25 | 0.25 | 0.25 | 0.5 | 0.5 | 0.25 | 58.5 |
| **People** | **4** | **6.5** | **6.5** | **7.5** | **7.25** | **6.25** | **4.75** | **2.25** | **1,075.5** |

- The plan has 1,075.5 days, and the estimate has 1,076. They fit.
- The city's data stays in its country, so Jaipur works with made-up data. Two people travel for the work with real data. Legal checks early which visa allows this work. If none does, a partner firm in the country does it.
- The reserve of 124 days is not in this table. For a team of seven it is about one month (7 × 18 = 126).

So the plan says **10 months**, and the offer promises **11**. The portal goes live at the end of month 5.

The next chapter turns this into a price: [from effort to price](#win-pricing).

## A worked example

This page went into the final offer. You can copy its form.

```text
LAKEVIEW WATER · EFFORT AND CALENDAR

Scope       Customer portal and work orders, as in our answer table.
            Not included: changes in the billing system, devices,
            running the service after the extra care.

Effort      Planned work           1,076 person-days
            Reserve for risks        124 person-days
            Offer                  1,200 person-days

Calendar    Portal live: end of month 5
            Work orders and moving house live: middle of month 9
            End of extra care: month 10 in the plan, month 11 promised

Basis       16 parts, each with low, likely and high effort, estimated
            by the people who do such work. 20,000 simulated runs:
            8 of 10 stay within the offer. Checked against ten finished projects.

Depends on  A1  One product owner of the city, answers in 3 working days
            A2  Data comes from one source, in one format
            A3  Usable test copy of the billing system by the end of month 1

If A3 is late, the portal date moves by the same number of days,
and we agree the cost of the waiting time as a change.

Next number End of month 2, after discovery
```

Showing the reserve to the client is a choice. In a fixed price, many companies show only the total. If you show it, expect the question "Can we take it out?", and bring the list of risks.

Arjun says one sentence to Jennifer, the IT director, in the presentation:

> "The largest unknown is your billing system. If we can see a test copy early, you get the lower half of our range. If not, you'll hear it from us in the same week."

## Six months later

NeemTree won the contract. It is now the end of month 6. The portal is live, four weeks later than planned. The team compares each finished part with its estimate. The numbers are rounded, so a sum can differ by a day or two.

| Finished part | Expected | Real | Difference |
|---|---|---|---|
| 1 Discovery, backlog, solution design | 63 | 68 | +5 |
| 2 Screen design and accessibility | 48 | 49 | +1 |
| 3 Sign-in and customer accounts | 38 | 33 | −5 |
| 4 Bills | 37 | 39 | +2 |
| 5 Payments | 49 | 47 | −2 |
| 6 Outage messages | 32 | 28 | −4 |
| 8 Work orders: office screens | 64 | 66 | +2 |
| **10 Interface to the billing system** | **88** | **151** | **+63** |
| 11 Other interfaces | 54 | 52 | −2 |
| 13 Platform, security, monitoring | 58 | 55 | −3 |
| **All ten** | **529** | **588** | **+59** |

"Nine parts needed 437 days in place of 442," reads Anjali. "We're really good!"

"And number 10 needed 63 more," says Mohan. "That's half of our reserve in one line."

### Where the estimate was wrong

1. **The billing interface.** The team got access in month 1, but the test copy was almost empty. A *usable* copy came seven weeks late (A3). This explains 22 of the 63 days. The other 41 days are our own mistake. The documents from 2009 didn't mention three special cases, such as how corrected bills are rounded. A sample of 50 real bills, without names, would have shown them in a day. We never asked for it in the written questions.
2. **A forgotten part.** Some customers have no e-mail. The city must send them a letter when they move house. No part covered it. It now has its own estimate: about 17 days.
3. **The data move.** Many old customer records have no valid address. The team now expects 69 days in place of 58.

"Who has no e-mail today?" asks Anjali about the letter.

"My grandmother," says Divya. "And many people who pay their water bill on the first day."

One range was right: the high number for the interface was 175, and 151 is below it. The *middle* was wrong.

### Where they stand now

"Are we safe?" asks Rajesh, the CEO.

"Likely, but not surely," says Mohan. "We're 26 days below the offer, and the field app is still open."

Compare the new total with the two limits below it. All numbers are person-days.

| | Days |
|---|---|
| Spent until the end of month 6 (plan: 707) | 752 |
| Expected for the rest, estimated again | 422 |
| **New total** | **1,174** |
| Offer | 1,200 |
| Change paid by the city, for the late test copy | 22 |
| **New limit** | **1,222** |

- The forecast is 98 days above the plan of 1,076. Most of the reserve is used, but it was there for this. For example, an extra developer has helped for 45 days.
- Arjun ran the simulation again for the open parts. In 77% of the runs the total stays within 1,200, and in 90% within 1,222.
- The plan has 369 days left, but the work needs 422. So the project ends in month 11. That is still the promised date.
- Mohan told the city in month 4, when the interface passed 100 days. Jennifer wasn't happy, but not surprised. A3 was in writing.

### What the team learned

The team could write "estimate better" on the wall. That helps nobody. Each lesson got a habit that somebody can check.

| Lesson | New habit |
|---|---|
| Old documents are not the system | In each bid with an old system, ask in writing for a sample of real data |
| An unseen system needs a wider range **and** a higher middle | Nobody may write a likely number for a system that nobody has opened |
| The forgotten part was a group of people, not a function | Walk through the list once for each type of user |
| An assumption without a date is weak. A3 had a date | Each assumption has an owner, a date and a result if it fails |

**What Mohan still watches every Monday.** The field app is only one third done, and its range is wide. Staying within the limit is likely, but not certain. Lakeview now asks for two small extras. How to handle that is in [contracts and change](#win-contracts).

## What goes wrong

| Mistake | What you see | What to do |
|---|---|---|
| Only visible functions are estimated | Design, tests and go-live use up the profit | Start with a standard list of parts |
| The likely sum goes into the offer | A chance of 7% looks like a plan | Give the P80 to the person who decides |
| The same risk sits in the range and in the list | The price gets too high | Range for normal work, list for events |
| Reserve is hidden or cut first | Everybody discovers it too late | Own line, own owner, monthly report |
| Effort divided by any number of people | "20 people, three months" | Find the longest chain first |

## Say it in an interview

**1. "Walk me through an estimate for a fixed-price bid."**

> "I split the scope into about 15 to 20 parts, including design, tests, data and go-live. The people who do such work give me a low, a likely and a high number for each part. I add named risks with a chance. Then I run a simple simulation and read two numbers: the middle for our plan, and the 80% value for the offer. The difference is a visible reserve. At the end I check the result against similar finished projects, and I write down what it depends on."

Put your own example here: a bid where you led the breakdown, with the number of parts and what you did with the risks.

**2. "How do you explain a reserve to a client who wants it removed?"**

> "I show what it's for. Each risk has a name, a chance and an effect in days. Then I ask which of them the client can take away. For example, early access to a test system removes one. If a risk goes, its days go too. If it stays, somebody must carry it. In a fixed price that's us, so it's in the price. In time and materials it's the client. What I don't do is delete the reserve and keep the risk."

Put your own example here: a reserve that you defended, or a risk that a client removed by helping early.

**3. "Tell me about an estimate that was wrong."**

> "On one project, an interface to an old system took much longer than our likely number. Part of it was waiting for access. But part was our own mistake: we trusted old documents and didn't ask for real data. The total stayed inside the offer, because we had a visible reserve, and we told the client early. Since then I don't accept a likely number for a system that nobody has opened. I ask for a data sample during the bid."

*This example comes from the story. Replace it with a true one of your own.*

Put your own example here: a true miss of your own, with its numbers and the new habit.

## Check your understanding

**1. The likely numbers add up to 1,000. Why is it dangerous to offer 1,000?**

<details><summary>Answer</summary>

Parts can be much longer but only a little shorter, they go wrong together, and risks come on top. In the simulation only 7% of the runs stay within 1,000 days.

</details>

**2. What is the difference between a wide range and a risk?**

<details><summary>Answer</summary>

A range covers normal ups and downs of work that will surely happen. A risk is an event with a chance, such as a missing test system. Each belongs in its own table.

</details>

**3. Why does the plan say 10 months and the offer 11?**

<details><summary>Answer</summary>

The longest chain takes 10 months. The reserve of 124 days is about one month of a team of seven. The promise includes it, the plan doesn't.

</details>

**4. After six months the total is fine. Why look at each part?**

<details><summary>Answer</summary>

The sum hides the lesson. Nine parts were nearly right, and one was 63 days off. Only the detail shows what to change in the next bid.

</details>

## Self-check

- Which part of my current plan is about a system that nobody in the team has opened?
- Is my reserve a visible line, and does each risk behind it have a name?
- For the last three finished parts, do I know the estimate and the real effort?

## Sources

- [Three-point estimation](https://en.wikipedia.org/wiki/Three-point_estimation), Wikipedia: the formulas, and the condition that parts are independent
- [Establishing the project budget](https://pressbooks.ulib.csuohio.edu/projectmanagement2ndedition/chapter/9-4-establishing-the-project-budget/), Cleveland State University: a reserve for known risks is part of the planned budget
- Bent Flyvbjerg, [From Nobel Prize to Project Management](https://arxiv.org/abs/1302.3642): comparison with similar finished projects
- All Lakeview numbers are invented. They are calculated with the script on this page. The forecast after six months uses the same method.
