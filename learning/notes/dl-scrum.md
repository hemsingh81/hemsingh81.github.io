---
title: Ch 3 · Scrum, one full sprint day by day
track: Running the project
date: 2026-12-24
summary: One two-week sprint at Harbor & Pine, from Monday's planning to the last retrospective. For each step you see what the Scrum Guide says, what teams commonly add, and the words people use.
---

Ten seconds, please. Say the goal of your team's current sprint in one sentence, without looking at the board. Was that difficult? Then follow this team for ten working days. After that, you can run a sprint that ends with something a client can really open.

## Learning objectives

After reading this page, you'll be able to:

- Explain Scrum on one page, with its three accountabilities, five events and three artifacts.
- Separate what the Scrum Guide says from what teams add.
- Write a sprint goal, and plan the work with an honest capacity.
- Handle a new urgent wish in the middle of a sprint.
- Run a daily, a review and a retrospective that change something.

## In short

In Scrum, a small team works in rounds of the same length, called **sprints**. Each sprint has one **goal**. At the end there's a result that really works. The team shows it, learns and plans the next round.

The Scrum Guide is short. It doesn't mention story points, user stories, velocity or a "definition of ready". Teams add these, and some of them help. But know which is which. Then you can stop what doesn't help, and it's still Scrum.

The secret of a good sprint isn't speed. It's **finishing few things, together, around one goal**.

## The story

Friday evening in Jaipur, early morning at **Harbor & Pine** on the US west coast. It is the review at the end of a sprint. The first morning reports are live. Now the team builds the next group, the cash reports. John, head of investment operations, has a coffee and ten minutes.

Mohan, the Scrum Master, shares the board. Nine items stand in the column "In progress". The column "Done" is empty.

"So where are we?" asks John.

"The file reader is ninety percent done," says Amit, a senior developer. "The cash report is also ninety percent. The alarm maybe eighty."

"What can my team open on Monday?"

Nobody answers. Swati, who tests, looks at the table.

"I'm not angry," says John. "But I've had ninety percent for two sprints now. I can't open ninety percent. My people still come in at 4:30 and copy the cash numbers by hand."

After the call the team stays. "We worked so hard," says Amit. That's true.

Divya, the product owner on NeemTree's side, asks a simple question: "What was the goal of this sprint?"

They read the notes. The goal was: *continue the work on reports*.

"That's not a goal," says Divya. "That's a description of being alive."

They laugh, a little. Then they plan the next sprint differently: one goal, few items, and nothing counts before it works. This chapter follows that sprint.

## Words you need

| Word | Simple meaning |
|---|---|
| Sprint | A round of work with a fixed length of one month or less |
| Sprint Goal | The one reason why this sprint is worth doing |
| Product Backlog | The ordered list of everything the product may need |
| Sprint Backlog | The goal, the chosen items and the plan for this sprint |
| Increment | A usable result that meets the Definition of Done |
| Definition of Done | The quality level that every result must have |
| Refinement | Making backlog items smaller and clearer. Not an official event |
| Velocity | How much a team finished in past sprints. A common addition |
| Capacity | The time that people really have |
| Impediment | Something that stops the team |

## Key takeaways

- A sprint without a clear goal becomes a list of busy people.
- **Start less, finish more.** Work together on the most important item.
- The daily is for the **Developers**. It's not a report to a manager.
- During the sprint, the **scope may move**. The goal and the quality don't.
- A review shows a working product. A retrospective ends with **one change** that has an owner.

## Scrum on one page

Scrum has very few parts. This is what the Scrum Guide of November 2020 says, in our words.

| Three accountabilities | Five events | Three artifacts, each with a commitment |
|---|---|---|
| **Product Owner**: orders the work by value | **Sprint**: holds all the others | **Product Backlog** with a Product Goal |
| **Scrum Master**: helps the team and the company to use Scrum well | **Sprint Planning** and **Daily Scrum** | **Sprint Backlog** with a Sprint Goal |
| **Developers**: everybody who builds the result, testers too | **Sprint Review** and **Sprint Retrospective** | **Increment** with a Definition of Done |

Swati reads the last row twice. "I'm not a developer. I test."

"In Scrum you are one," says Mohan. "Everybody who builds the result."

"Good," says Swati. "Then I also decide how much we start."

One round looks like this. Follow the three arrows with a text on them. They carry what the team has learned.

```mermaid
flowchart TB
  PB["Product Backlog<br/>ordered by the Product Owner"]
  SP["Sprint Planning<br/>why, what, how"]
  SB["Sprint Backlog<br/>goal, items, plan"]
  DS["Daily Scrum<br/>every day, 15 minutes"]
  INC["Increment<br/>meets the Definition of Done"]
  REV["Sprint Review<br/>what did we learn?"]
  RET["Sprint Retrospective<br/>what do we change?"]
  PB --> SP --> SB --> DS
  DS -->|new plan for the day| SB
  DS --> INC
  INC --> REV --> RET
  REV -->|new and changed items| PB
  RET -->|next sprint| SP
```

- The increment can go live **before** the sprint ends. The review isn't an approval gate.
- Learning goes back to the backlog, and to the way of working.

The longest times are 8 hours for planning, 4 for the review and 3 for the retrospective. They are for a sprint of one month. For two weeks, events are usually shorter. For example, this team plans for 3 hours. The daily is always 15 minutes.

> **Limit:** for a flow of urgent tickets, [Kanban](#dl-flow) fits better. For the choice, read [Which method fits?](#dl-method)

## What the guide says and what teams add

An addition isn't wrong. It's your choice, so you must be able to say why you use it. For example: "We use points because a big difference shows us that somebody knows more than the others."

| Topic | The Scrum Guide says | Common addition | Our advice on the addition |
|---|---|---|---|
| **Work items** | "Product Backlog items", in any form | User stories | Often useful, see [Stories, slices, ready and done](#dl-backlog) |
| **Size** | The Developers do the sizing. No method named | Story points, person-days | Use what helps the talk. Don't compare teams |
| **Forecast** | Past results help. Burn-downs are only an option | Velocity | For your own planning only, never as a target |
| **Daily** | Progress to the goal, a plan for the day. Free form | "Yesterday, today, problems?" | Can turn into a report. Walk through the board instead |
| **Preparation** | Refinement goes on all the time | Weekly refinement meeting, "Definition of Ready" | Good as a checklist, harmful as a strict gate |
| **Start** | Nothing special | "Sprint zero" | Call it inception, and keep it short |
| **Unfinished work** | Goes back to the Product Backlog. Not shown in the review | "90% done", moved on automatically | Ask again if it's still important |

A word about story points. Ron Jeffries, who says that he may have invented them, wrote in 2019 that he is a little sorry. He suggests cutting work into very small pieces instead.

> **Mini-challenge:** a manager asks you to raise the velocity by 20% in the next quarter. What will probably happen, and what do you offer?

<details><summary>Answer</summary>

The number will rise, because the team will give bigger points to the same work. Nothing arrives faster. Offer something the client can feel: "Let's shorten the time from *started* to *used by John's team*. I'll show you that every two weeks, and what slows us down."

</details>

## Before day 1: a goal and an honest capacity

A **sprint goal** is one sentence about a result for a person. Test it with this question: "How will we see on the last day that it's true?"

| Weak goal | Better goal |
|---|---|
| Continue the work on reports | On Friday, John's team uses our cash report instead of copying numbers |
| Finish items 14 to 22 | A late file is noticed by us, not by John |

Then count the real time. The team has six Developers, so 60 person-days in two weeks (numbers of the story). But nobody has 60.

1. One person is away for 3 days: 60 − 3 = 57.
2. Events cost time. Planning 3 hours, ten dailies 2.5 hours, refinement 3 hours, review 1.5 hours, retrospective 1.5 hours. Together 11.5 hours per person, or 69 hours for six people. That's about 9 days of 8 hours: 57 − 9 = 48.
3. The team keeps about 20% for questions and surprises, for example a mail with the word "urgent". Here that's 10 days: 48 − 10 = **38 person-days**.

So they choose items for at most 38 days, not for 60. This sum is an addition too. The guide only says that the Developers choose how much they take, with help from past results.

> **Limit:** capacity in days is a help for honest planning, not a contract. If you use it to check each person, people will hide reserves in it.

## Week one, day by day

**[Guide]** marks what comes from the Scrum Guide. **[Added]** marks a common practice.

**Day 1, Monday: Sprint Planning [Guide].** Three questions: why, what and how. *Why:* Divya presents the goal about the cash report. *What:* the Developers choose six items. *How:* they plan the first days in detail and the rest roughly. Amit wants to start four items at once. "Two," says Swati. "I can't test four things on day nine."

**Day 2, Tuesday: Daily Scrum [Guide].** At 14:00 in Jaipur, for the Developers. They look at the board from right to left, so first at the work that is nearly finished **[Added]**. The question is: "What brings us closest to the goal today?" For example, a report that only needs a test comes before a new alarm.

**Day 3, Wednesday: an impediment.** The test file from the outside data platform has an empty currency field. Amit has already written two mails about it. Mohan takes over: "You go on with the good rows. I'll call their support today, with John's team on the line." That's the Scrum Master's work **[Guide]**.

**Day 4, Thursday: a new wish.** John writes: "We also need a report on currency risk by Friday. Urgent!" Amit is ready to help. Divya calls John first:

> "John, I understand that it's important. This sprint has one goal: on Friday next week, your people stop copying cash numbers. If we take the new report now, I believe we lose that goal. What happens if the new report comes in the sprint after?"

John thinks. "Then I do it by hand once more. Fine. Cash first." The wish goes to the Product Backlog, at the top. Scope may be discussed at any time, but no change may endanger the goal **[Guide]**.

**Day 5, Friday: refinement and a first result.** For 90 minutes the team makes the next items smaller **[Added as a meeting, the activity is in the Guide]**. In the afternoon, the first small slice works: one report for one fund, with real data, in the test system.

> **Mini-challenge:** what would you do if John had said: "No, the currency report is more important. It's a request from the regulator with a date"?

<details><summary>Answer</summary>

Then the goal itself may have lost its value. Say so openly: "Then we change the plan, not only add to it." If the Sprint Goal is obsolete, the Product Owner can cancel the sprint. Only the Product Owner can. Then the team plans again, with the new goal. It should be rare.

</details>

## Week two, day by day

**Day 6, Monday: bad numbers.** The team runs the report for all 12 funds. Three don't match the numbers of John's team. In the old sprint, this would have come out on the last day. Now there are five days left.

**Day 7, Tuesday: a daily that changes the plan.** Compare two versions of the daily:

| A report | A plan |
|---|---|
| "Yesterday I worked on the reader. Today I continue. No problems." | "Three funds are wrong. That's the biggest danger to our goal." |
| Everybody speaks to Mohan | People speak to each other |
| Nothing changes afterwards | Amit and Swati check the three funds together, two others stop the export |

Two of the three funds had a simple rounding mistake. The third fund holds foreign currency and needs the empty field from day 3. So the Developers call Divya. Together they take two decisions: the export to a spreadsheet leaves the sprint, and the special fund becomes its own item for later. Scope moves, openly. Quality doesn't.

**Day 8, Wednesday: live before the end.** The report for one fund meets the Definition of Done. John's team uses it on Thursday morning, next to the manual version. An increment may go live before the sprint ends **[Guide]**.

**Day 9, Thursday: no new work.** The alarm for a late file is still open. Arjun, the architect, wants to begin a nice new design for next month. "Is it for the goal?" asks Swati. It isn't, so Arjun helps to test the alarm.

**Day 10, Friday: review and retrospective [Guide].** At 20:00 in Jaipur, it's 6:30 in the morning for John in winter. The review isn't a slide show. John's own colleague opens the report, live, for 11 funds. Then everybody discusses the backlog: what's next, and did something change on John's side? After that, the team meets alone for the retrospective.

The next sprint starts on Monday. There's no pause between sprints **[Guide]**.

In two weeks, the team needed John only three times. Each time it was about a decision or a real result, never about a percentage.

```mermaid
sequenceDiagram
  participant J as John
  participant D as Divya
  participant T as Team in Jaipur
  D->>T: Day 1 Goal cash report
  J->>D: Day 4 New urgent report?
  D-->>J: After this goal, agreed
  T->>D: Day 7 One fund needs more time
  D->>J: Day 7 11 funds now, one later. Is this fine?
  J-->>D: Yes, we do one by hand
  T->>J: Day 10 Review, your colleague opens the report
```

## Product owner and Scrum Master in a client project

Scrum has **one** Product Owner: one person, not a committee. In service companies there's often a "proxy" on our side who only carries messages to the client. A messenger can't decide, so the team waits. For example, "Do we show two digits or four?" leaves on Monday and comes back on Thursday.

At Harbor & Pine, one short mail from John solved it:

> "Divya may decide the order of the backlog and the details of a report. I decide on new reports, on dates and on money. If Divya can't reach me within one working day, Divya decides and tells me."

Mohan also has two jobs: project manager and Scrum Master. The Scrum Guide doesn't name a project manager, but in a client contract somebody must look after money and dates. If one person does both, say aloud which job is speaking. For example: "As project manager, I need a date for the contract. As Scrum Master, I'm quiet again." In the daily and the retrospective, it's only the Scrum Master.

> **Limit:** if the client gives nobody the right to decide, don't pretend. Work in two-week rounds if you like, and raise the missing decision as a risk.

## A worked example

This is the sprint sheet of the team, as it looked on day 10. Copy the form for your own sprint.

```text
SPRINT SHEET     Team: Morning reports      Length: 10 working days
Sprint Goal:     On Friday, John's team uses our cash report
                 instead of copying numbers.
Capacity:        38 person-days        Planned: 36

Item                                    Days   Result on day 10
1 Read the file and check its total      8     Done
2 Cash report for one fund               7     Done, live on day 8
3 Cash report for the other funds        9     Done for 10. Special fund split off, day 7
4 Alarm when the file is late            5     Done
5 Compare with the manual report         4     Done
6 Export to a spreadsheet                3     Taken out on day 7

Definition of Done:
  code reviewed / tests green / numbers compared with the client's own /
  logs without client data / runbook updated / works in the test system
Goal reached?    Yes, for 11 of 12 funds. One fund still by hand.
```

The planned items add up to 8 + 7 + 9 + 5 + 4 + 3 = 36 days, so within the 38. The sprint before had nine started items and none finished. Now five are finished, by the same people.

And the retrospective? The team uses three questions: what helped, what hurt, what do we change? There are eleven notes on the wall.

"Let's do them all," says Amit.

"Then in two weeks we'll have the same eleven," says Mohan. "Which one would have helped us most?"

They choose **one** change:

| Change | Who | How we'll see it |
|---|---|---|
| Ask the data platform for a full test file *before* planning | Mohan, by Wednesday | On day 1 of the next sprint, all fields are filled |

John's last sentence in the review is: "On Monday my people can come one hour later. Tell the team."

**Two things are still open.** One fund is still copied by hand. And the review at 20:00 costs the team a Friday evening. That's the topic for the next retrospective.

## What goes wrong

These problems rarely come from Scrum itself. The team of this chapter had the first two, and all its meetings took place.

| Mistake | What you see | What to do |
|---|---|---|
| No real goal | "Continue the work on..." | Write a result for a person, with a day |
| Everything is started | Many open items, nothing done | Limit open items, test early |
| The daily is a report | Everybody looks at the manager | The manager listens or stays away for a week |
| Unfinished work moves on silently | The same item in three sprints | Back to the backlog, decide again |
| Review with slides | Kind words, no feedback | The client uses the product, live |
| Retrospective without result | "Same topics as last time" | One change, one name, check it next time |

## Say it in an interview

**1. "Describe how your team runs a sprint."**

> "We start with one goal, written as a result for a real person. The developers choose the work and leave time for surprises. Every day, they check for 15 minutes what brings us closer to the goal. We start few things and finish them together. If something takes longer, we cut scope with the product owner, never quality. In the review, the client uses the product and gives feedback. And our retrospective ends with one change that has a name on it."

Put your own example here: a sprint with a clear goal, and what a user could do after it.

**2. "A client adds urgent work in the middle of the sprint. What do you do?"**

> "I don't say no, and I don't say yes at once. The product owner asks two questions. What happens if it waits until the next sprint? And if it can't wait, what should we take out? Very often it can wait, when the client sees what they'd lose. If it's really more important than our goal, we change the plan openly. The worst answer is to add it quietly, because then both things are late."

Put your own example here: a real urgent request, the question you asked, and what the client chose.

**3. "Which part of Scrum do you change, and why?"**

> "I keep the core: one goal, a real definition of done, a review with users and a retrospective. Story points, velocity and a definition of ready aren't in the Scrum Guide, so I treat them as tools. If points start an argument about numbers, we use small items and count them. If a ready checklist blocks useful work, we use it as a talk, not as a gate. I can always explain which problem an addition solves."

Put your own example here: an addition that your team stopped or started, and what became better.

## Check your understanding

**1. Name two things that many people believe are part of Scrum, but the guide doesn't mention.**

<details><summary>Answer</summary>

For example story points and velocity. Also user stories, a "definition of ready" and "sprint zero". They are additions, so you may use them or leave them.

</details>

**2. What may change during a sprint, and what may not?**

<details><summary>Answer</summary>

The scope may be made clearer and discussed again with the Product Owner. The Sprint Goal must not be put in danger, and quality must not go down.

</details>

**3. Why did the team split off the special fund on day 7, and not on day 10?**

<details><summary>Answer</summary>

On day 7 it was an open decision with Divya and John. On day 10 it would only have been an excuse.

</details>

**4. An item is almost finished on the last day. What happens to it?**

<details><summary>Answer</summary>

It isn't released and isn't shown as a result in the review. It goes back to the Product Backlog. The Product Owner decides again how important it is.

</details>

## Self-check

- Can every person in my team say the goal of this sprint in one sentence?
- Which addition do we use only because we always did?
- What changed in our work because of the last retrospective?

## Sources

- Ken Schwaber and Jeff Sutherland: [The Scrum Guide, November 2020](https://scrumguides.org/scrum-guide.html). All lines marked [Guide] come from it.
- Ron Jeffries: [Story Points Revisited, 2019](https://ronjeffries.com/articles/019-01ff/story-points/Index.html).
- Scrum.org: [Demystifying the Definition of Ready](https://www.scrum.org/resources/blog/ready-or-not-demystifying-definition-ready-scrum), on why it isn't part of Scrum and how it can harm.
