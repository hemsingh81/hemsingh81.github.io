---
title: Ch 2 · Which method fits?
track: Running the project
date: 2026-12-24
summary: Waterfall, Scrum, Kanban, hybrid and scaled methods, explained by the problem each one solves. Five questions help you choose, part by part, and explain your choice to a client.
---

Forty people are on a ship, and in week 30 the ship arrives. No method in the world can move that week. May a team still work in short cycles and learn on the way? After this page, you can choose a way of working for each part of a project, and explain it to a client who wants a date.

## Learning objectives

After reading this page, you'll be able to:

- Explain waterfall, Scrum, Kanban and hybrid in one plain sentence each.
- Ask five questions that show which method fits a piece of work.
- Design a hybrid plan with fixed gates outside and short cycles inside.
- Decide if you need a scaling framework, or only fewer dependencies.
- Explain your choice to a client who wants a date.

## In short

A method is an answer to a problem. **Waterfall** helps when change is expensive and the need is well known. **Scrum** helps when you must learn from users while you build. **Kanban** helps when work arrives all the time and can't wait for a plan. **Hybrid** joins them: fixed gates for money, safety and dates, with short cycles inside.

Don't choose one method for the whole project. Choose for each **part**. Ask how much is known, what a change costs, which dates are fixed, how work arrives and who can decide quickly. And never use a method as an excuse for having no date.

## The story

**SteppeStar Energy** is making its gas plant in Central Asia bigger. NeemTree Digital builds the online certificates for the handover of finished systems. A *system* here is a finished part of the plant, for example a pump station with its pipes. Without its certificates, a system can't be handed over, even when every bolt is in place.

It is the first planning meeting. Five vendors sit around the table. Robert, head of completions, has put a large paper plan on the wall. One line is red: **first handover, week 30**.

"I need your plan up to this line," says Robert.

Arjun, the architect, has prepared slides with two-week sprints. "We work in an agile way," Arjun begins. "We can show you the next two weeks. After that, we learn and adapt."

Robert looks at the wall, then at Arjun. "In week 30, a ship brings the test crew. Forty people. The ship does not learn and adapt."

Some people laugh. Arjun doesn't.

Then a vendor on the other side makes the opposite offer: a full specification of all 60 certificate types, signed by week 16, and the software after that.

"And if the inspectors on site can't work with it?" asks Divya, the product owner on NeemTree's side.

"Then you raise a change request," says the vendor.

Linda, who looks after the contracts, closes her folder. "So one of you can't give me a date," she says. "And the other one gives me a date for something nobody has tried. Is there a third way? You have until Thursday."

There is. It takes Arjun, Divya and Mohan two evenings to find it.

## Words you need

| Word | Simple meaning |
|---|---|
| Waterfall (predictive) | Plan everything first, then do the steps one after another |
| Iteration | A short round of work with a result at the end |
| Sprint | An iteration in Scrum, one month or less, always the same length |
| Kanban | A way to manage a flow of work, with a limit on work in progress |
| WIP | Work in progress: started, not finished |
| Hybrid | A planned mix of predictive and agile parts |
| Gate | A point where somebody decides, with proof, if we go on |
| Dependency | Team A can't go on until team B has finished something |
| Scaling | Making one method work for several teams on the same product |
| Work package | A part of the project that can be planned on its own |

## Key takeaways

- Choose the method **for each part**, not for the whole project.
- **Fixed date** and **short cycles** can live together, if the scope can move.
- A gate asks for **proof that something works**, not for a finished document.
- Before you add a scaling framework, **remove dependencies**.
- Tell the client what stays fixed and what may move. Don't tell them a method name.

## Five questions before you name a method

Start with the work, not with the method. Ask these five questions about each work package:

| Question | Answer A points to a plan | Answer B points to short cycles |
|---|---|---|
| 1. How well do we know the need? | Done many times, clear rules | Users will only know when they see it |
| 2. What does a late change cost? | A lot: steel, permits, contracts | Little: some code and a new test |
| 3. Which dates are fixed from outside? | Many, with other people waiting | Few, or only the last one |
| 4. How does the work arrive? | As one large, known package | Piece by piece |
| 5. Who can decide, and how fast? | A board, once a month | One person, within a day |

Divya tries it on the certificates. "Do we know the need? I say A. We have the list of all 60 types."

"We know their names," says Arjun. "Do we know how an inspector fills one in, standing outside in the wind?"

"No," says Divya. "So for the app, it's B."

If most answers are A, plan first. For example, a steel pipe with the wrong length can cost months. If most are B, use short cycles. A wrong word on a screen costs an hour. If the work of question 4 arrives every day without warning, think of Kanban.

Here is the same choice as a path. Look how many questions you must pass before you reach "Scrum".

```mermaid
flowchart TB
  S["One work package"]
  Q1{"Does work arrive<br/>every day, unplanned?"}
  Q2{"Is the need clear and<br/>a late change expensive?"}
  Q3{"Are there fixed dates or<br/>approvals around it?"}
  K["Kanban"]
  W["Plan first<br/>waterfall"]
  H["Hybrid<br/>gates outside, cycles inside"]
  A["Scrum or another<br/>agile method"]
  S --> Q1
  Q1 -->|yes| K
  Q1 -->|no| Q2
  Q2 -->|yes| W
  Q2 -->|no| Q3
  Q3 -->|yes| H
  Q3 -->|no| A
```

- How work arrives comes first, because it decides the rhythm.
- Client projects often have dates or approvals around them. That's why many end at "hybrid", also the ones that call themselves agile.

> **Limit:** the diagram gives a first idea, not a decision. Question 5 can change everything. Without a person who decides within a day or two, even a perfect Scrum team waits. For example, a question from Monday waits for a board that meets on the last day of the month.

## What each method is good at

"Explain it so that I can repeat it to Linda," says Mohan. So Arjun leaves out the foreign words, and takes a bridge, a kitchen and a repair shop.

**Waterfall** is like building a bridge. You calculate, draw, get approval, then build. Its strength is a clear order and early agreement. Its weakness is late feedback: you learn at the end if people can use the result.

**Scrum** is like cooking for a new guest. You serve a small plate, watch the face and cook the next one. A small team works in rounds of the same length and shows a usable result. Its weakness is that it needs a product owner with real power to decide. [One full sprint, day by day](#dl-scrum) shows how it works.

**Kanban** is like a good repair shop. Every car is on a board, and no mechanic has five open cars. New work starts only when there is space. Its strength is flow. Its weakness: without some planning, big goals disappear behind small jobs. [Kanban and flow](#dl-flow) goes deeper.

| | Waterfall | Scrum | Kanban |
|---|---|---|---|
| **Rhythm** | Phases | Fixed rounds, one month or less | No rounds needed |
| **What is limited** | Change | Time | Work in progress |
| **Client sees results** | Mostly late | Every round | Whenever an item is ready |
| **Good question to ask** | "Are we on plan?" | "Did we reach the goal?" | "What is stuck, and since when?" |
| **Fits well** | Hardware, permits, moves with one try | A new product with real users | Support, small changes, operations |

Which one is "best"? A 2024 survey by the Project Management Institute reported about equal performance for predictive, hybrid and agile teams. Project people spoke about their own work there, so it isn't proof. But it's a good reason to argue less about names.

> **Limit:** "we do a bit of everything" is not hybrid. If nobody can say which part follows which rules, you have the disadvantages of all methods.

> **Mini-challenge:** a client wants to move 400 user accounts to a new login system, in one weekend, with one try. Which method, and what would you still take from the agile side?

<details><summary>Answer</summary>

Plan first: the need is clear, the date is fixed, and a late change is expensive. Write the steps, the times and the way back. From the agile side, take the early test: move 10 real accounts two weeks before, learn, and correct the plan.

</details>

## Hybrid: fixed gates outside, short cycles inside

Hybrid works when you decide clearly **what is fixed and what may move**. In most projects with a hard date, this is a good rule:

- **Fixed:** the date, the budget range, safety, legal rules, the interfaces between vendors.
- **May move:** the number of features, their order, the details on the screen. For example, if a list is sorted by date or by name.

Then place **gates**. A gate is a decision with proof. It costs one hour, not one month. A good gate asks for something that works. Everything in the left column can be true, and still nobody can use anything:

| Weak gate | Strong gate |
|---|---|
| "The specification is signed" | "One real certificate went from the tablet to the archive" |
| "Development is 80% complete" | "Two inspectors used it on site for one day" |
| "The vendor confirms the interface" | "Five vendors sent a valid test message" |

Between the gates, the team works in short cycles and changes the order of features. At the gate, nobody discusses features. You look at the proof and decide: go on, go on with less scope, or stop and repair.

You can say this to a client word for word:

> "Your date is fixed, and we respect it. What can move is how many certificate types are ready. We build them in the order of your handover. Every two weeks you can see which ones work. At four fixed points, you decide with us if we are still safe."

> **Limit:** this needs scope that can really move. If the law or a contract demands all of it on that day, then short cycles don't create time. You need fewer promises, more time, or a manual way for the missing part.

## Several teams: first cut dependencies

When three or more teams build one product, they wait for each other. Frameworks for scaling try to organise the waiting. But less waiting is better than well-organised waiting.

So go in this order:

1. **Cut dependencies.** Let one team deliver a whole user result. For example, the team that builds the search screen may also change the search data. Agree interfaces early and give everybody a test version.
2. **Add one short meeting** of team representatives, two or three times a week. People call it Scrum of Scrums. Topic: who waits for whom?
3. **Use one backlog and one product owner** for one product.
4. **Only then** think about a framework.

If you still need one, read the middle column first. It says how big you must be.

| Framework | Made for | Main idea |
|---|---|---|
| **Nexus** | About three to nine Scrum teams, one product | One product owner, one backlog, a small group that takes care of integration |
| **LeSS** | Up to eight teams, one product. LeSS Huge is for more | Stay as close to normal Scrum as possible |
| **SAFe** | Bigger organisations. One "release train" is generally 50 to 125 people | Common planning for many teams, linked with budgets |

There's no solid proof that one framework beats the others. So choose by size and by what the client already uses.

> **Mini-challenge:** a client with 14 people in two teams asks you to introduce SAFe "to be more professional". What do you say?

<details><summary>Answer</summary>

Ask for the problem first: "What goes wrong today that this should solve?" Then offer the small step: "With two teams, one common backlog and a 15-minute talk twice a week will solve most of it. SAFe is made for groups of about 50 people and more. If your company already plans that way, we'll join its planning dates. We don't need our own version."

</details>

## Explain the choice to the client

Clients rarely ask "Which method?" They ask "When, how much, and what if?" Answer that question. This template fits on half a page. Copy it for each work package.

```text
WAY OF WORKING            Work package:
What we know well:
What we must still learn:
Fixed (date, rule, budget, interface):
May move:
Method in one sentence:
You see something working:   every ___ weeks
You decide at these gates:
Who decides on your side, and how fast:
We change this choice if:
```

The last line is important. A method is a decision like any other, and you may correct it. Look at it again after about six weeks.

If somebody wants only the plan, ask: "Which line in this plan is a guess, and how can we test it early?"

## A worked example

Back to SteppeStar, Wednesday evening (numbers of the story). Arjun, Divya and Mohan cut the project into four work packages and ask the five questions for each one.

| Work package | Need known? | Late change | Outside dates | Work arrives | Method |
|---|---|---|---|---|---|
| **Shared integration** of five vendors | Mostly | Very expensive, five contracts | Many | One package | Plan first, with an early test |
| **Certificate app** for inspectors | Only partly | Cheap | The last one only | Piece by piece | Hybrid: two-week sprints between gates |
| **Rollout on site**: tablets, network, training | Yes | Expensive, people must travel | Many | One package | Plan first |
| **Support** after the first system | No | Cheap | None | Every day | Kanban |

Then they count back from Robert's red line. The rule is: keep a reserve before a date that can't move.

| Gate | Week | The proof | If it fails |
|---|---|---|---|
| **1. Interface** | 4 | All five vendors signed one interface page and have a test version | Robert calls the missing vendor |
| **2. First certificate** | 14 | One certificate type goes from tablet to archive, in the test system | Stop new types, repair the path |
| **3. Site trial** | 22 | Three inspectors use it on site for one week | Fewer types, more training |
| **4. Go/no-go** | 27 | All types for the first system ready, paper way tested as well | Use paper for the missing types |
| **First handover** | 30 | | The test crew arrives |

In this picture, the boxes with a week should stay where they are. What happens in the boxes between them may change.

```mermaid
flowchart TB
  G1["Gate 1, week 4<br/>interface signed"]
  C1["Five sprints<br/>one certificate, start to end"]
  G2["Gate 2, week 14<br/>first certificate works"]
  C2["Four sprints<br/>more types, in handover order"]
  G3["Gate 3, week 22<br/>inspectors try it on site"]
  C3["Repair and practise<br/>paper way ready"]
  G4["Gate 4, week 27<br/>go or no-go"]
  H["Week 30<br/>first handover"]
  G1 --> C1 --> G2 --> C2 --> G3 --> C3 --> G4
  G4 -->|three weeks reserve| H
```

- Between gate 1 and gate 3 there are 18 weeks, so nine sprints of two weeks.
- In the last three weeks, nothing new is planned. They're for the problem that nobody has thought of yet.

And the scope? Of the 60 certificate types, Divya asks Robert only one thing: "Which ones do you need for the first system?" Robert's team counts **22**. The other 38 come later, in the order of the next systems.

"Why didn't you tell us?" asks Arjun.

"All five of you talked about 60," says Robert. "Nobody asked."

This one question makes the project possible.

On Thursday, Arjun shows no slides. Arjun writes the four gates on Robert's paper plan, by hand, and says:

> "Week 30 is fixed. By then you need 22 certificate types, not 60. We build them in the order of your handover. In week 14 you'll see the first one work. In week 22 your own inspectors test it on site. If a type isn't ready in week 27, we use paper for that one, and the ship still has work to do."

Robert looks at the wall for a long time. "This I can explain to my boss."

**What happened.** Gate 1 was one week late, because the fifth vendor had not signed. Robert made the call, as agreed. In the site trial, the inspectors couldn't use the small buttons with gloves on. That took one sprint to repair. A specification would never have shown it. In week 27, 20 of the 22 types were ready. For the other two, the team used paper.

**Two notes stay on Robert's wall.** The two paper types meant double work for the document office for five weeks. And the fifth vendor still answers slowly. [Teams far apart and many vendors](#dl-distributed) looks at that problem.

## What goes wrong

Most of these problems come from a decision that nobody made.

| Mistake | What you see | What to do |
|---|---|---|
| "We're agile, so we have no date" | The client stops trusting you in week one | Give the date, and say what may move |
| Sprints inside a waterfall contract | Every small change needs a signature | Agree which changes the product owner may decide alone |
| Gates ask for documents | Signed papers, nothing works | Ask for a working proof at each gate |
| One method for support and project | Urgent tickets destroy every sprint | Separate the work, use Kanban for support |
| Framework before problem | Many new meetings, the same waiting | Name the dependency and remove it |
| Method fixed forever | "That's our process" | Review the choice after six weeks |

## Say it in an interview

**1. "Do you prefer waterfall or agile?"**

> "I prefer to look at the work first. I ask how much we know, what a late change costs, which dates are fixed, how the work arrives and who can decide quickly. In one project, the integration of several vendors was planned in detail, because changes there were expensive. The user app in the same project was built in two-week cycles, because we had to learn from the users. So my normal answer is a clear mix, and everybody knows which part follows which rules."

*This example comes from the story. Replace it with a true one of your own.*

Put your own example here: a project with two parts that needed different ways of working.

**2. "The client wants a fixed date, and your team wants to be agile. What do you do?"**

> "I don't see a conflict. The date is fixed, so the scope must be able to move. First I ask the client which part is really needed on that day. Usually it's much less than the full list. We build in that order and show working pieces every two weeks. I add a few gates with proof, for example a trial with real users. And we agree a manual way for anything that isn't ready."

Put your own example here: a hard date that you reached by cutting scope. Say what was left out.

**3. "How do you work with many teams on one product?"**

> "First I try to need less coordination. I give each team a whole user result, and I agree the interfaces early, with a test version for everybody. Then I use one backlog, one product owner and a short talk between the teams a few times a week. If the client already uses a framework, I join its planning dates. I don't start with a big framework, because I know of no solid proof that one is better. I start with the problem we can name."

Put your own example here: two or more teams that waited for each other, and what you changed.

## Check your understanding

**1. Why do you choose a method for each work package and not for the project?**

<details><summary>Answer</summary>

Because the parts are different. An interface between five vendors is expensive to change, so it needs a plan. A screen for users is cheap to change and needs feedback. One method for both hurts one of them.

</details>

**2. What makes a gate strong?**

<details><summary>Answer</summary>

It asks for proof that something works, for example a real message or a trial with users. It also says who decides, and what happens if the proof is missing.

</details>

**3. Which question made the SteppeStar plan possible?**

<details><summary>Answer</summary>

"Which certificate types do you need for the first system?" The answer was 22, not 60. The date stayed fixed and the scope became smaller, in agreement with the client.

</details>

**4. What should you do before you introduce a scaling framework?**

<details><summary>Answer</summary>

Cut dependencies, use one backlog with one product owner, and try a short regular talk between the teams. A framework organises waiting. It doesn't remove the reason for it.

</details>

## Self-check

- Which part of my project follows the wrong rules today?
- Can my client say which things are fixed and which may move?
- What was the proof at our last gate: a document, or something that worked?

## Sources

- Scrum: [The Scrum Guide, 2020](https://scrumguides.org/scrum-guide.html). Kanban: [The Kanban Guide, May 2025](https://kanbanguides.org/english/).
- Project Management Institute: [Pulse of the Profession 2024, The Future of Project Work](https://www.pmi.org/learning/thought-leadership/future-of-project-work). We could read only summaries of this survey, so this page gives no numbers from it.
- Scaling: [Nexus Guide, January 2021](https://www.scrum.org/resources/online-nexus-guide), [LeSS Framework](https://less.works/less/framework), [SAFe: Agile Release Train](https://framework.scaledagile.com/agile-release-train).
- The five questions, the gates and the order of steps for several teams are working practice, not research results.
