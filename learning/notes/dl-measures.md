---
title: Ch 14 · Measure performance without harm
track: Running the project
date: 2026-12-24
summary: Which numbers help a team, a delivery, a client and a person, and which ones do damage. With the five DORA metrics, a full earned value calculation, a simple value check and a fair way to review people.
---

One of the numbers on this page is 1.0. It means: "We've done all the work that was planned until today." That sounds good. But a project that ends a year late shows the same 1.0 on its last day. After this page, you can tell a number that helps you decide from a number that only looks good.

## Learning objectives

After reading this page, you'll be able to:

- Start with a question and find the number that answers it
- Read the five DORA metrics and avoid their usual traps
- Calculate earned value and explain the result in plain words
- Check if the client really got value
- Review a person fairly, without a ranking by points

## In short

A number is useful when it **answers a question and changes a decision**. So you measure four different things, and you never mix them: how the team works, how the delivery goes, what the client gets, and how a person grows. For the team, use a few flow numbers and compare it only with its own past. For the delivery, compare planned, finished and spent work. That is called earned value. For the client, go back and ask if the promised result happened. For people, use talks and examples, not points. Always look at two or three numbers together. A single number that becomes a target soon stops telling the truth.

## The story

Rajesh, the CEO, likes simple tables. "Anita, I want one page," says Rajesh. "All teams, their points for each sprint, best team at the top."

Anita, head of delivery, asks for the numbers. The Harbor & Pine team has 62 points. The SteppeStar team has 31 (numbers of the story).

"So SteppeStar is half as good?" asks Rajesh.

Within a week, everybody knows about the table. In the next planning, a task at SteppeStar that was always 3 points is suddenly 8. "We're not cheating," somebody says. "We were always too modest."

Two sprints later, SteppeStar has 58 points. Rajesh is happy. "You see? Measuring works!"

Arjun puts another page next to the table. "These are the vendor connections at SteppeStar. By now, three of five should work. How many do you think work?"

"With 58 points? Four?"

"One," says Arjun. "It was one before the table, too."

Nobody speaks. Then Mohan says: "We've almost doubled our points. And nothing is different for the client."

Rajesh looks at both pages for a long time. "Then tell me which numbers I should ask for," Rajesh says. It's a very good question, and this page answers it.

## Words you need

| Word | Simple meaning |
|---|---|
| Metric | A number that you measure in the same way every time |
| Story points | A team's own rough size for its tasks |
| Velocity | Points that a team finishes in one sprint |
| Lead time | How long a change takes from one point to another |
| Baseline | The value or plan that you compare with |
| Planned value (PV) | What the work planned until today is worth |
| Earned value (EV) | What the really finished work is worth |
| Actual cost (AC) | What you have spent until today |
| CPI and SPI | Two ratios: for cost and for time. Below 1 means worse than planned |
| Goodhart's law | A measure that becomes a target stops being a good measure |

## Key takeaways

- Begin with **the decision**, then choose the number.
- Compare a team with **its own past**, never with another team.
- Count **finished results**, not effort or closed tasks.
- Earned value shows the size of a problem, and the **details show where it is**.
- Judge people by **talks, examples and agreed goals**, not by points, lines or hours.

## Start with the question

Anita tries a small test with the points table. "If SteppeStar has fewer points than Harbor & Pine, we will..." Anita stops. "We'll do nothing. We can't even say if it's bad."

Do the same test before you collect a number. Finish this sentence: "If this number goes up or down, we will ___." If you can't finish it, don't collect it.

```mermaid
flowchart TB
  Q["What do we want to decide?"]
  T["How does the team work?<br/>Flow and stability"]
  D["Will the delivery arrive?<br/>Earned value, working parts"]
  V["Does the client get value?<br/>Result before and after"]
  P["How does a person grow?<br/>Talks and examples"]
  B["Add a second number that shows harm"]
  U["Use it for one quarter, then keep or drop it"]
  Q --> T --> B
  Q --> D --> B
  Q --> V --> B
  Q --> P
  B --> U
```

- The four boxes in the middle have different readers. A CEO doesn't need the team's review time.
- The box about people has no arrow to a second number. Rajesh asks if somebody forgot it. Nobody did.
- The "second number" protects you. For example, a support team ends its calls faster, and more customers call again the next day. Only the second number shows that.

| Question | Useful number | Second number | Harmful number |
|---|---|---|---|
| Can we deliver changes quickly? | Change lead time | Change fail rate | Lines of code |
| Will we be ready on the date? | Working parts against the plan | Open serious faults | "90% done" |
| Is the client satisfied? | A short monthly question | Repeated complaints | One score a year |
| Is the team healthy? | A team survey, extra hours | People who leave | Points for each person |

> **Limit:** some things can't be measured well, such as trust or good design. Then write one honest sentence instead, for example: "The client now calls us before there's a problem." A bad number for an important thing is worse than no number.

## Measure how the team works

**Use velocity only inside the team.** "But a point is a point," says Rajesh.

"No," says Mohan. "For one team, a new login page is 3 points. For the other team, the same page is 8."

Points are an agreement inside one team. The team can use its velocity to plan its next sprint, and that's all.

**The five DORA metrics** come from a research programme on software delivery. They fit a team that runs its own service.

| Metric | Question in plain words | Group |
|---|---|---|
| Change lead time | How long from saved code to the live system? | Speed |
| Deployment frequency | How often do we release? | Speed |
| Failed deployment recovery time | How fast do we recover from a bad release? | Speed |
| Change fail rate | How many releases need an immediate repair? | Stability |
| Deployment rework rate | How many releases are unplanned, because of an incident? | Stability |

DORA calls the two groups *throughput* and *instability*.

"Five?" asks Rajesh. "I asked for one page, and I hoped for one number."

"With one number, you'd get the points table again," says Anita.

DORA itself warns about the traps. Don't turn a metric into a goal, and don't use only one. Don't compare systems that are very different, and don't start a competition between teams. For example, a team that must release every day can cut one change into five pieces. The number rises, and the user sees nothing new. For the promise about a running service, see [SLOs and error budgets](#sre-slos).

**Look from more than one side.** The authors of the SPACE framework (2021) say that one metric can't show productivity. SPACE stands for five dimensions, which means five sides of the work:

| Dimension | Meaning in plain words | Example |
|---|---|---|
| **S**atisfaction and well-being | How content and healthy are the people? | Survey, signs of burnout |
| **P**erformance | Does the work have the right result? | Reliability, use by customers |
| **A**ctivity | How much is done? | Number of changes or releases |
| **C**ommunication and collaboration | How well do people work together? | Quality of reviews, time until a new person can work well |
| **E**fficiency and flow | Can work go on without waiting? | Time without interruptions, waiting time |

The authors advise metrics from at least three dimensions, and at least one should come from a survey. Never use activity alone to judge a person or a team.

**Ask the people too.** Developer experience, or **DevEx**, is how the daily work feels to developers. A 2023 paper, partly by the same authors, names three parts:

- **Feedback loops:** how fast do I get an answer, for example from a test or a review?
- **Cognitive load:** how much must I keep in my head to do a task?
- **Flow state:** can I work with full attention?

Every month, ask the team two questions: "What slowed you down most?" and "How easy was it to do good work, from 1 to 5?" Collect the answers without names, and show only the result for the team. If four people out of seven write "the test system is slow", you know what to repair first.

**AI makes this more important.** In a 2025 study by METR, experienced developers took about 19% longer with AI tools. Newer data, published in February 2026, points to a gain, but METR calls that evidence very weak. So don't report "faster with AI" from a feeling. Measure the time from idea to live, and the faults.

> **Mini-challenge:** a team releases twice as often as three months ago. Is it better?

<details><summary>Answer</summary>

You can't know yet. Look at the change fail rate and the rework rate. If they're stable, it's probably good news. If they rise, the team only ships its repairs faster.

</details>

## Measure if the project gives value

"That project was on time and in budget," says Mohan about an older one.

"And was it worth it?" asks Rajesh.

Mohan opens three files. "I can tell you how many hours we spent."

A project can keep its date and its budget and still give nothing. So agree on a value check before you build:

1. **Write the promise as a result.** "Certificates are ready faster", not "the system is live".
2. **Measure today's value** before anything changes. Later, nobody can do it any more.
3. **Agree who measures,** how, and on which date after go-live.
4. **Measure again** after one month and after three months.
5. **Report it honestly,** also when other things have helped.

Copy this card for each important goal. For example, the number could be "days from the last check to the signed certificate". The second number could be "certificates that come back because of a mistake".

```text
VALUE CARD
Goal in the client's words:
Number we use:                     Second number (harm):
Value today:            measured on:          by:
Value we hope for:                 by:
Who measures after go-live:        dates:
What else could change this number:
Result after 1 month:              after 3 months:
What we decide with it:
```

**For satisfaction,** ask a little and often. One question a month works: "How well did we help you this month, from 1 to 5, and what is one thing to change?" The second part is worth more than the number. You may also hear of the Net Promoter Score (NPS), which asks if people would recommend you. A 2007 study of 21 firms didn't find that it was clearly better than other measures at predicting growth. With five contacts at a client, any average is weak. Read the answers instead.

> **Limit:** you'll rarely prove that only your project caused a better number. Perhaps the client also hired two people. Say "since go-live", not "because of us", and name the other changes.

## Review people fairly

People aren't metrics. If you count closed tickets, you get small tickets. If you count lines, you get long code.

"So who is my best developer?" asks Rajesh.

"Perhaps somebody at the bottom of your table," says Anita. "One person helped five others last month. In points, this person looks lazy."

A fair review looks at four things, with examples for each:

| Area | Question | Where you see it |
|---|---|---|
| Results | What did the person finish that others use? | Demos, client feedback |
| Quality | Does the work last? | Reviews, faults that come back |
| Team | Who got better because of this person? | Answers from colleagues |
| Growth | What can the person do now that was hard a year ago? | One-to-one notes |

- **Agree the goals at the start,** two or three, in writing.
- **Collect examples during the year,** with dates. For example: "12 March, found the wrong tax rule before the release." Otherwise only the last month counts.
- **No surprises.** The person should have heard every critical point before. How to say it is in [feedback](#daily-feedback).
- **Look at the conditions.** A person with an unclear task and three projects can't show their best.
- **Check the law first.** Some countries limit how a company may measure or watch single employees. Ask HR or legal before you collect numbers about a person.

A sentence for the start of a review:

> "I'll begin with what I saw this year, with examples. Then I'd like to hear what I didn't see. The goal is that we both know what the next step is."

> **Mini-challenge:** Anita asks for the number of commits for each developer, "only for information". What do you answer?

<details><summary>Answer</summary>

Ask which decision needs it. Perhaps Anita wants to know who needs help. Then offer something better: a short talk about each person with examples. Explain the harm too: as soon as people know that commits are counted, they'll make more and smaller commits.

</details>

## A worked example

Rajesh asked: "Will SteppeStar arrive on time, and what will it cost?" Earned value answers this. The project is planned for ten months, and month five has just ended. The budget is 1,200 credits.

**Step 1: agree when something counts.** A vendor connection counts when its messages pass the agreed tests. Before that it's worth zero. "Zero? But it's almost finished!" says Mohan. Arjun nods and types the zero. The other parts count by accepted pieces.

**Step 2: fill in the table.** Planned value is budget × planned share. Earned value is budget × finished share.

| Part | Budget | Planned by now | Finished | PV | EV |
|---|---|---|---|---|---|
| Certificate capture | 300 | 100% | 100% | 300 | 300 |
| Approval flow | 200 | 100% | 80% | 200 | 160 |
| Shared integration, 5 vendors | 280 | 60% (3 of 5) | 20% (1 of 5) | 168 | 56 |
| Handover packs | 220 | 20% | 10% | 44 | 22 |
| Testing and acceptance | 120 | 10% | 5% | 12 | 6 |
| Training and go-live | 80 | 0% | 0% | 0 | 0 |
| **Total** | **1,200** | | | **724** | **544** |

The accounts show that 690 credits are spent. So AC = 690.

**Step 3: calculate.** Each line has one small step.

| Number | Calculation | Result | In plain words |
|---|---|---|---|
| Cost variance | EV − AC = 544 − 690 | −146 | The finished work cost 146 more than planned |
| Schedule variance | EV − PV = 544 − 724 | −180 | Work worth 180 is missing |
| CPI | EV ÷ AC = 544 ÷ 690 | 0.79 | For each credit, we get 0.79 of work |
| SPI | EV ÷ PV = 544 ÷ 724 | 0.75 | We did 75% of the planned work |
| Forecast, same trend | Budget ÷ CPI = 1,200 ÷ 0.788 | 1,522 | 27% over the budget |
| Forecast, rest goes to plan | AC + (budget − EV) = 690 + 656 | 1,346 | 12% over the budget |
| To-complete index | (budget − EV) ÷ (budget − AC) = 656 ÷ 510 | 1.29 | To keep the budget, the rest must go 29% better than planned |

**Step 4: ask about time.** SPI has a weak point. At the end of every project, all work is finished, so SPI goes back to 1.0, even if the project is a year late. *Earned schedule* repairs this. It asks: in which month should we have had today's result?

The plan had a value of 400 at the end of month three and 570 at the end of month four. We have 544. So we are at 3 + (544 − 400) ÷ (570 − 400) = 3.85 months, and five months have passed. We are 1.15 months late. The time ratio is 3.85 ÷ 5 = 0.77. If this goes on, ten planned months become about 13.

**Step 5: look into the parts.** This is the most important step.

```mermaid
flowchart TB
  A["Whole project<br/>SPI 0.75"]
  B["Shared integration<br/>SPI 0.33"]
  C["All other parts together<br/>SPI 0.88"]
  D["112 of the 180 missing credits"]
  E["Talk to the other vendors, not to our developers"]
  A --> B
  A --> C
  B --> D --> E
```

The integration alone explains 62% of the missing work. The team waits for test data and formats from the vendors.

"So I wanted to push the people who are waiting," says Rajesh slowly.

More points would never have shown this. One question stays open: the accounts show only the total cost. Ask for the cost of each part before you say where the extra 146 credits went.

**What Arjun told Rajesh:**

> "We're about five weeks late today. If nothing changes, we'll need about 13 months instead of ten, and 27% more budget. Most of the delay comes from one part: the vendor connections. We need a decision from the steering group, not more speed. I'd like to bring three options."

How this decision was prepared is in [status, risks, steering and change requests](#dl-governance).

**What changed.** The table with the points is gone. Once a month, Rajesh gets one page for each project: working parts against the plan, the cost forecast, the client's answer and the biggest risk. In the first month, two projects looked worse than before. Nobody was blamed, and both got help.

**What still isn't perfect.** The finished shares of the smaller parts are still partly a judgement. And Rajesh sometimes asks which project is best. Then Anita answers: "Best at what?"

> **Limit:** earned value needs a stable plan and clear pieces of work. If the scope changes every two weeks, as at CarePetal, use working features, the value card and the monthly cost instead.

## What goes wrong

Rajesh recognises the last line. "We have 40 numbers on a screen in the hall," says Rajesh. "I only look at the clock next to them."

| Mistake | What you see | What to do |
|---|---|---|
| A number becomes a target | Points rise, results don't | Remove the target, count working parts |
| Teams are ranked | They hide help and problems from each other | Compare each team with its own past |
| "90% done" counts as 90% | The last 10% takes months | Zero until accepted, then the full value |
| Only one number | Speed rises, faults too | Always add a second number |
| No value from before | Nobody can prove a benefit | Measure before you build |
| 40 numbers on a dashboard | Nobody looks at it | Keep the five that changed a decision |

## Say it in an interview

### "How do you measure the performance of a team?"

"I start with the question behind it. If the question is 'do they deliver well?', I look at lead time and release frequency, always together with the fail rate. I compare the team with its own past, not with others. I don't use velocity for this, because points are only a private planning tool. And I ask the team every month what slows it down. The answer often shows the real problem earlier than the numbers. Then we change one thing and look again."

Put your own example here: a number that helped a team to find and remove one obstacle.

### "Explain earned value to a manager in one minute."

"Imagine three numbers on one date. First, the work that we planned to finish by today. Second, the work that is really finished, at its planned price. Third, the money that we've spent. If we've finished less than planned, we're late. If we've spent more than the finished work is worth, we're too expensive. Let's say we've spent 690, and the finished work is worth 544. Then each credit gives us 0.79 of work. If that goes on, we need about 27% more budget. Then I look at which part causes it."

Put your own example here: a project where you compared finished work with money spent, with rounded numbers.

### "Your boss wants to rank developers by output. What do you say?"

"I first ask what they want to achieve. Usually it's a fair bonus, or finding people who need help. Both are good goals. Then I explain what a ranking does: people choose easy tasks, stop helping others and make the number look good. Instead, I offer a review with four areas: results, quality, help for the team and growth, each with real examples. It takes more time than a table. But it's fairer, and good people stay. For people who don't perform, I show clear goals and dates."

Put your own example here: a time when you changed a harmful measure or explained why you didn't want it.

## Check your understanding

**1. Why can't you compare the velocity of two teams?**

<details><summary>Answer</summary>

Points are a team's own agreement about size. Two teams use two different scales.

</details>

**2. EV is 544, PV is 724 and AC is 690. Is the project late, too expensive, or both?**

<details><summary>Answer</summary>

Both. EV is lower than PV, so it's late. EV is lower than AC, so the finished work cost more than planned.

</details>

**3. Why is SPI misleading near the end of a project?**

<details><summary>Answer</summary>

When all work is finished, EV equals PV. So SPI goes back to 1.0, also for a late project. Earned schedule measures the delay in time instead.

</details>

**4. What must you do before the project starts so that you can show value later?**

<details><summary>Answer</summary>

Measure today's value, and agree who measures again, how and when.

</details>

## Self-check

- Which number do we collect that has never changed a decision?
- Which of our numbers could people improve without helping the client?
- For my current project: what was the value before we started, and who wrote it down?

## Sources

- [DORA: software delivery performance metrics](https://dora.dev/guides/dora-metrics/), with the five metrics and the traps.
- [The SPACE of Developer Productivity](https://www.microsoft.com/en-us/research/publication/the-space-of-developer-productivity-theres-more-to-it-than-you-think/), Forsgren and others, 2021. The dimensions are in the [full paper](https://doi.org/10.1145/3453928).
- [A framework for DevEx metrics](https://www.infoq.com/articles/devex-metrics-framework), an article by Noda, Storey, Forsgren and Greiler about their [2023 paper](https://doi.org/10.1145/3595878).
- [METR: update on the AI productivity study](https://metr.org/blog/2026-02-24-uplift-update/), February 2026.
- [US Department of Energy: earned value reference card](https://www.energy.gov/sites/default/files/2019/03/f60/DOE%20EVMS%20Gold%20Card%2020190308.pdf), with the formulas.
- [Walt Lipke: Earned Schedule](https://www.earnedschedule.com/Docs/April%2019_Earned%20Schedule_Walt%20Lipke.pdf), 2019.
- [Ipsos: Net Promoter, a longitudinal examination](https://www.ipsos.com/en-us/node/137616), 2007.
- The value card and the review areas are advice from practice. The calculation uses invented numbers and was checked with a script.
