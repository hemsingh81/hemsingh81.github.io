---
title: Start here · Banyan Gulf Energy and the map
track: Oil and Gas Domain
date: 2026-12-24
summary: The map of the track. The oil and gas industry in five minutes, the invented company Banyan Gulf Energy with its people and numbers, the crisis of each chapter in one line, and four reading orders.
---

This page is the map of the track "Oil and Gas Domain". It matters because good software for a plant begins with understanding the plant. After this track, you can sit in a room with drillers, operators and accountants, and ask the right questions.

## Learning objectives

After reading this page, you'll be able to:

- Explain in five minutes what the oil and gas industry does
- Say who is who at Banyan Gulf Energy and at NeemTree Digital
- Find the chapter for the problem that you have today
- Choose a reading order for an interview, for completions, for data or for safety

## In short

This track follows one software architect, Arjun, who has never seen an oil field. The client, Banyan Gulf Energy, has wells, pipelines, a gas plant and a second plant that is being built. In each chapter something doesn't fit: two depths, two totals, two permits, or a green dashboard that isn't true.

Each chapter first shows how the real work is done. Then come the data, the architecture, a worked sum, and words for an interview. At the end you also read what still isn't perfect, because real projects end like this.

The companies and people are invented. The public cases are marked, and they have sources.

## The industry in five minutes

Oil and gas sit in the small holes of deep rock. A company gets a licence, searches, drills and hopes. If it finds enough, it builds wells and plants, and produces for decades. The oil goes through pipes to a terminal and on to a refinery. The gas is cleaned and sold to a grid, or it's cooled until it's liquid and goes on a ship.

This diagram shows the parts of the business and the chapters that teach them.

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
- Chapters 2, 3, 9 and 10 follow the oil. Chapters 4 and 5 follow the steel.
- Chapters 6, 7 and 8 are about each single day in the plant.
- Chapters 11 and 12 bring the numbers together, for decisions and for reports.

Four facts make this industry special for software people:

1. **It's long-lived.** A plant can run for 30 years or more. Your data will live longer than your application.
2. **It's shared.** Several companies often own one field. One runs it, and all check the numbers.
3. **It's measured, not counted.** Each volume has a temperature, a pressure and an uncertainty.
4. **It's dangerous.** Software informs people. It doesn't replace a safety barrier.

**Think of it like this:** the industry is like a very long kitchen. At one end somebody finds the vegetables, and at the other end somebody serves the meal. Between them are many cooks who never meet. The comparison stops at the danger: in a kitchen, a small leak doesn't stop the whole house.

## The world of the story

**Banyan Gulf Energy**, or "Banyan" for short, is a mid-size energy company on a hot coast. This table is the fact sheet for all chapters.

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

One number needs care already here. Banyan *operates* 90,000 barrels a day. But its own share, before royalty, is 66,000, because partners own a part of Heron. [Chapter 1](#og-chain) shows the sum.

**NeemTree Digital** is an IT service company in Jaipur. You may know it from [Running the project](#dl-story) and [Winning the work](#win-story). Here it's Banyan's partner for data and software.

## The people

You don't need to learn the names now. Come back when you forget who is who.

This table shows the people at Banyan, with the question that each one asks most often.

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

And these are the people at NeemTree.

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

Read the middle column. If you think "I know this", open that chapter first.

| Chapter | The crisis | What you can do after it |
|---|---|---|
| **1** · [From rock to customer](#og-chain) | Rohan asks who the user is, and nine people give nine answers | Explain the chain, the roles, the contracts and the money |
| **2** · [Wells and drilling data](#og-wells) | The report says 2,940 m, the live page says 2,914 m, and the next safe stop is close | Treat depth, time and late data correctly |
| **3** · [Production and allocation](#og-production) | Two partners receive two different totals for the same month, and both files are called "final" | Share a total by hand, and correct a closed month openly |
| **4** · [Building a plant](#og-projects) | 31 drawings are on site in two revisions, and pipes were already built | Control tags, documents and progress across companies |
| **5** · [Completions and handover](#og-completions) | The dashboard says 98% and is green. Robert says: "We don't have air on Monday" | Model systems, punch lists, certificates and readiness |
| **6** · [Process safety and permits](#og-safety) | Two correct permits hang on the wall, and together they are dangerous | Know barriers, permits and the limits of software |
| **7** · [Control systems and OT security](#og-ot) | A vendor offers a small box to look at one pump, "free of charge" | Read plant data safely, and handle remote access |
| **8** · [Maintenance and shutdowns](#og-maintenance) | The AI is right about the pump, and the shelf for the spare part is empty | Judge a prediction by the action behind it |
| **9** · [Pipelines and custody transfer](#og-pipelines) | 2,300 barrels are missing between two meters. Is it a leak? | Compare meters, and build a ticket that is evidence |
| **10** · [Refining, blending and trading](#og-refining) | The crude was six credits cheaper, and the month was worse | Explain margin, planning and price risk |
| **11** · [The data platform and digital twin](#og-data-platform) | "How many wells do we have?" There are 14 lists, and no two are equal | Build master data and an honest value case |
| **12** · [Emissions and the energy change](#og-emissions) | A satellite saw a methane cloud, and the report has almost nothing on that day | Calculate, measure and prove emissions |
| **13** · [Nine cases to decide](#og-cases) | Six decisions at Banyan and three public accidents and attacks | Decide first, then compare |

Two more pages help you on the way:

- [Words, units and formulas](#og-cheatsheet): more than 100 words, conversions and 16 sums
- [40 interview questions](#og-interview): spoken answers for an architect who goes to an energy client

You'll see some ideas again and again: a number needs its reference, a warning needs an owner, and a correction needs a new version. That's on purpose. They come up in almost every part of the industry.

> **Note:** each chapter stands alone. The numbers of the fields, the plants and the shares are the same everywhere. But the chapters don't add up to one single history, day by day.

## Where to begin

Choose the line that fits your situation. These are four ways through the track.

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

**Practice differs from company to company.** Names of phases, certificates and roles change. The chapters show a common way and say so. At the client, their procedure is right.

**This isn't engineering, safety, legal or trading advice.** The sums help you to understand and to ask. Real decisions belong to qualified people, to the code and to the contract.

**Respect the accidents.** Some public cases in this track are about people who died. They're here because the industry learned from them. Speak about them calmly, without blame, also in an interview.

> **Limit:** you can't learn a plant from a screen alone. If you get the chance, go there. Wear the helmet, listen more than you speak, and ask an operator to explain one normal day.

## Key takeaways

- The oil goes from the rock through wells, pipes and tanks to a refinery. The steel goes from an idea through drawings and certificates to a running plant.
- Banyan operates 90,000 barrels a day, but its own share is 66,000, before royalty. The basis of a number matters from the first page.
- Each chapter has a crisis, the real work behind it, the data, the design and the sum.
- Choose your way: interview, completions, data, or plant and security.
- Your own examples make the difference in an interview. Write them down while you read.

## What next?

Begin with [Chapter 1 · From rock to customer](#og-chain), or keep the [cheat sheet](#og-cheatsheet) open in a second window.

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
