---
title: Start here · Banyan Gulf Energy and the map
track: Oil and Gas Domain
date: 2026-12-24
summary: The map of the track. The oil and gas industry in five minutes, the invented company Banyan Gulf Energy with its people and numbers, the crisis of each chapter in one line, and four reading orders.
---

It's Arjun's first day with the new client, and the coffee isn't even cold. "We make 90,000 barrels of oil a day," says John. "66,000," says Sarah, without looking up. Nobody at the table is surprised, and nobody explains it. Arjun writes down both numbers and a question mark.

After this page, you'll know who is right, who these people are, and which of the 13 puzzles you want to open first.

## Learning objectives

After reading this page, you'll be able to:

- Explain in five minutes what the oil and gas industry does
- Say who is who at Banyan Gulf Energy and at NeemTree Digital
- Find the chapter for the problem that you have today
- Choose a reading order for an interview, for completions, for data or for safety

## In short

This track follows one software architect, Arjun, who has never seen an oil field. The client, Banyan Gulf Energy, has wells, pipelines, a gas plant and a second plant that is being built. In each chapter something doesn't fit: two depths, two totals, two permits, or a green dashboard that isn't true.

Each chapter begins with the trouble. Then it shows how the real work is done, the data, the architecture, a worked sum, and words for an interview. At the end, something is always still open, because real projects end like this.

The companies and people are invented. The public cases are marked, and they have sources.

## The industry in five minutes

Follow one barrel of oil from Banyan's field Date Palm. This morning, it still sits in the small holes of deep rock. Years ago, a company got a licence for this place, searched, drilled and hoped. It found enough, so it built wells and plants.

Now the barrel comes up, together with water and gas, and is separated from them. It travels 180 km through a pipe to a terminal, waits in a tank, and goes on to a refinery. There, a part of it becomes petrol. The gas takes its own way. It's cleaned and sold to a grid, or it's cooled until it's liquid and goes on a ship.

"So it's a supply chain," says Rohan. "Like in a shop."

"Nearly," says Kavita. "But here the goods get bigger when they're warm. And they can burn."

Find the box where your own work would sit. The number in it is a good first chapter for you.

```mermaid
flowchart TB
  A["Find and drill<br/>Ch 2"] --> B["Produce and share<br/>Ch 3"]
  B --> C["Move, store, measure<br/>Ch 9"]
  C --> D["Refine and trade<br/>Ch 10"]
  E["Design and build a plant<br/>Ch 4"] --> F["Complete and hand over<br/>Ch 5"]
  F --> B
  G["Keep it safe, controlled, healthy<br/>Ch 6, 7 and 8"] --> B
  B --> H["Data, AI and emissions<br/>Ch 11 and 12"]
```

- Chapter 1 explains the whole chain, the companies in it and the money.
- Chapters 2, 3, 9 and 10 follow the oil. Chapters 4 and 5 follow the steel. The two groups of people often use the same words for different things.
- Chapters 6, 7 and 8 are about each single day in the plant. One empty shelf or one blinking light can fill such a day.
- Chapters 11 and 12 bring the numbers together, for decisions and for reports. Then everybody sees that they don't fit.

Four facts make this industry special for software people:

1. **It's long-lived.** A plant can run for 30 years or more. Your data will live longer than your application. For example, a mechanic in year 20 needs the test paper from year one.
2. **It's shared.** Several companies often own one field. One runs it, and all check the numbers. A wrong total at Heron is wrong for three companies on the same morning.
3. **It's measured, not counted.** Each volume has a temperature, a pressure and an uncertainty. A shop can say "exactly 12 bottles". A meter says "about 30,000 barrels, at this temperature".
4. **It's dangerous.** Software informs people. It doesn't replace a safety barrier. A screen can say "valve closed", but only a check at the valve proves it.

**Think of it like this:** the industry is like a very long kitchen. At one end somebody finds the vegetables, and at the other end somebody serves the meal. Between them are many cooks who never meet. The comparison stops at the danger: in a kitchen, a small leak doesn't stop the whole house.

## The world of the story

**Banyan Gulf Energy**, or "Banyan" for short, is a mid-size energy company on a hot coast. Look for the row with the owners of Heron. It explains the two numbers from Arjun's first day.

| Thing | Fact in the story |
|---|---|
| **Heron** field | Offshore, three platforms, 40 producing wells, 60,000 barrels of oil a day |
| **Date Palm** field | Onshore, 110 producing wells, 30,000 barrels of oil a day |
| Gas | 120 million standard cubic feet a day |
| Owners of Heron | Banyan 60% and operator, Coral Peak Resources 25%, Sandgrouse Oil 15% |
| Owner of Date Palm | Banyan, 100% |
| **Lagoon** | The gas plant, running for 9 years |
| **Lagoon Train 2** | A second line of the plant. It's being built: 212 systems, about 1,900 subsystems |
| Crude line | 180 km from Date Palm to **Pelican** terminal, with tanks and ship loading |
| **Bay Refinery** | 100,000 barrels a day, owned by a sister company |
| Money | "Credits". They are story numbers, not market prices |

So who was right, John or Sarah? Both. Banyan *operates* 90,000 barrels a day. But partners own a part of Heron, so Banyan's own share, before royalty, is 66,000. John runs the field, and Sarah counts what belongs to whom. [Chapter 1](#og-chain) shows the sum.

**NeemTree Digital** is an IT service company in Jaipur. You may know it from [Running the project](#dl-story) and [Winning the work](#win-story). Here it's Banyan's partner for data and software.

## The people

You don't need to learn the names now. Come back when you forget who is who.

Read the last column first. After two chapters, you'll know who is speaking before you see the name.

| Person | Job | The question this person asks |
|---|---|---|
| **John** | Operations director | "Can we run on Monday?" |
| **Mary** | Production manager | "Where did we lose barrels?" |
| **Robert** | Completions and commissioning manager of Train 2 | "Who can show me the certificate?" |
| **Linda** | Head of process safety | "Which barrier is weak today?" |
| **David** | Control systems lead | "Can they also change something?" |
| **James** | Maintenance and integrity manager | "Do we have the part?" |
| **Sarah** | Hydrocarbon accountant, later in trading | "Which version is this?" |
| **Emma** | Drilling engineer | "Measured from where?" |
| **Lisa** | Environment and emissions lead | "Where is the evidence?" |

And these people at NeemTree have to find the answers.

| Person | Job |
|---|---|
| **Arjun** | Solution architect, the main person. Knows software, learns oil |
| **Kavita** | Staff engineer who worked near plants before. Explains things to the others |
| **Rohan** | Junior developer. Asks the simple questions, and they're often the best ones |
| **Amit** | Senior developer |
| **Nisha** | Data engineer |
| **Sanjay** | Security engineer |
| **Nikhil** | AI engineer |

## The crisis of each chapter

Each row is somebody's bad day. Read only the middle column, and guess what went wrong. The row that you can't stop thinking about is your chapter.

| Chapter | The crisis | What you can do after it |
|---|---|---|
| **1** · [From rock to customer](#og-chain) | Rohan asks one harmless question: who is our user? Nine people give nine answers, and there's money for one screen | Explain the chain, the roles, the contracts and the money |
| **2** · [Wells and drilling data](#og-wells) | The report says 2,940 m, the live page says 2,914 m. The drill must stop at 2,960. Which number do you believe? | Treat depth, time and late data correctly |
| **3** · [Production and allocation](#og-production) | Two partners receive two different totals for the same month. Both files are called "final", and the auditors come on Monday | Share a total by hand, and correct a closed month openly |
| **4** · [Building a plant](#og-projects) | 31 drawings are on site in two revisions. The new ones were delivered, and the system confirmed it. Who told the crew? | Control tags, documents and progress across companies |
| **5** · [Completions and handover](#og-completions) | The dashboard says 98% and is green. Robert says: "We don't have air on Monday." What does Robert know? | Model systems, punch lists, certificates and readiness |
| **6** · [Process safety and permits](#og-safety) | Two permits hang on the wall. Each one is correct, and together they are dangerous. How can a computer see that? | Know barriers, permits and the limits of software |
| **7** · [Control systems and OT security](#og-ot) | A vendor offers a small box to look at one pump, "free of charge". David doesn't sound happy. Why not? | Read plant data safely, and handle remote access |
| **8** · [Maintenance and shutdowns](#og-maintenance) | The AI is right about the pump. The computer says that one spare part is in stock. The shelf is empty | Judge a prediction by the action behind it |
| **9** · [Pipelines and custody transfer](#og-pipelines) | 2,300 barrels are missing between two meters. Is it a leak? The patrol team is already on the road | Compare meters, and build a ticket that is evidence |
| **10** · [Refining, blending and trading](#og-refining) | The crude was six credits cheaper, and the month was worse. Where did the money go? | Explain margin, planning and price risk |
| **11** · [The data platform and digital twin](#og-data-platform) | "How many wells do we have?" There are 14 lists, and no two are equal. John wants one number by Friday | Build master data and an honest value case |
| **12** · [Emissions and the energy change](#og-emissions) | A satellite saw a methane cloud. The report has almost nothing on that day. Which one is wrong? | Calculate, measure and prove emissions |
| **13** · [Nine cases to decide](#og-cases) | Six decisions at Banyan where the wrong answer sounds good, and three public cases from official reports | Decide first, then compare |

Two more pages help you on the way:

- [Words, units and formulas](#og-cheatsheet): more than 100 words, conversions and 16 sums
- [40 interview questions](#og-interview): spoken answers for an architect who goes to an energy client

Three ideas come back again and again: a number needs its reference, a warning needs an owner, and a correction needs a new version. That's on purpose. For example, "2,940 metres" is useless until you know where the measuring began.

> **Note:** each chapter stands alone. The numbers of the fields, the plants and the shares are the same everywhere. But the chapters don't add up to one single history, day by day.

## Where to begin

Not everybody has time for 13 bad days. Find yourself in the left column.

| Your situation | Read in this order |
|---|---|
| **I have an interview in three days** | Day 1: [Ch 1](#og-chain) and [Ch 5](#og-completions). Day 2: [Ch 3](#og-production), [Ch 6](#og-safety) and [Ch 7](#og-ot). Day 3: the [cheat sheet](#og-cheatsheet) and the [40 questions](#og-interview), spoken aloud |
| **I work on completions and handover** | [Ch 4](#og-projects), [Ch 5](#og-completions), [Ch 6](#og-safety), [Ch 8](#og-maintenance), then the cases in [Ch 13](#og-cases) |
| **I build data platforms and integration** | [Ch 1](#og-chain), [Ch 11](#og-data-platform), [Ch 3](#og-production), [Ch 9](#og-pipelines), [Ch 2](#og-wells), [Ch 12](#og-emissions) |
| **I work with plants, sensors and security** | [Ch 7](#og-ot), [Ch 6](#og-safety), [Ch 8](#og-maintenance), [Ch 9](#og-pipelines), [Ch 13](#og-cases) |

If nothing is urgent, read from chapter 1 to 13. Two chapters a week is a good speed. In each chapter, do the small sums yourself. A calculator is enough, and it keeps you awake.

**Three days only?** Then don't try to read all. In each chapter of your list, read the story, the worked example and "Say it in an interview". Then speak one answer aloud, with an example of your own.

> **Mini-challenge:** you visit an energy client tomorrow. They say: "Our problem is the handover from the contractor." Which two chapters do you open tonight, and which question do you prepare?

<details><summary>Answer</summary>

Chapter 5 for completions and handover, and Chapter 4 for tags, documents and contracts. A good first question is: "Which gate do you mean, and who has control of the system before and after it?" The word handover can mean several gates, so ask before you answer.

</details>

While you read, keep one card for your own experience. You'll need it for the interview questions.

```text
MY OWN CASE
Where in the chain was my system?
Who decided what with it, and how fast?
Which number was trusted, and which one was not?
What went wrong, and what did I change?
What would I do differently after this track?
```

## Three honest rules

**Practice differs from company to company.** Names of phases, certificates and roles change. For example, an open point of category B in one project can be an A in the next. The chapters show a common way and say so. At the client, their procedure is right.

**This isn't engineering, safety, legal or trading advice.** The sums help you to understand and to ask. Real decisions belong to qualified people, to the code and to the contract.

**Respect the accidents.** Some public cases in this track are about people who died. They're here because the industry learned from them. Speak about them calmly, without blame, also in an interview.

> **Limit:** you can't learn a plant from a screen alone. If you get the chance, go there. Wear the helmet, listen more than you speak, and ask an operator to explain one normal day.

## Key takeaways

- The oil goes from the rock through wells, pipes and tanks to a refinery. The steel goes from an idea through drawings and certificates to a running plant.
- Banyan operates 90,000 barrels a day, but its own share is 66,000, before royalty. The basis of a number matters from the first page.
- Each chapter starts with a puzzle. Then come the real work behind it, the data, the design and the sum.
- Choose your way: interview, completions, data, or plant and security.
- Your own examples make the difference in an interview. Write them down while you read.

## What next?

Begin with [Chapter 1 · From rock to customer](#og-chain). It's Monday, eight o'clock, and Rohan has prepared one question. By the end of the meeting, the project has nine users, one budget and no plan. How do you build one screen for nine people?

Keep the [cheat sheet](#og-cheatsheet) open in a second window.

These tracks fit well next to this one:

- [Finance Domain](#fin-story): ledgers, trades and rules, with the same care for closed numbers
- [Health Domain](#hc-story): another world where a wrong number can hurt people
- [Running the project](#dl-story): status, risks and handover from the side of the supplier
- [Data engineering](#de-story): pipelines and lakehouse in depth

Questions for yourself:

- Which of the 13 crises have I seen in my own work?
- Which part of the chain do I not know at all?

## Sources

- US Energy Information Administration, [Oil and petroleum products explained](https://www.eia.gov/energyexplained/oil-and-petroleum-products/): a free introduction to the industry
- US Energy Information Administration, [Natural gas explained](https://www.eia.gov/energyexplained/natural-gas/): the same for gas
- Each chapter has its own list of sources. Banyan Gulf Energy, its partners, its people and all their numbers are invented.
