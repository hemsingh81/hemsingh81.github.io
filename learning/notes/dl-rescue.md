---
title: Ch 15 · Case study: the red project
track: Running the project
date: 2026-12-24
summary: A project reports green until the first full rehearsal fails. Follow the rescue week by week, take three decisions yourself, and copy the one-page recovery plan.
---

Friday evening, half past eight. The guard wants to lock the building. "Is something wrong with your project?"

"No," says Mohan, the project manager. "It's green." Behind Mohan, the whole team is still typing.

After this page, you know what to say on the day when green turns red. You also know what to do in the weeks after it, and why a new date has to wait.

## Learning objectives

After reading this page, you'll be able to:

- Tell a client that a project is red, with facts and a next step
- Stabilise a team before you change the plan
- Run a short assessment that looks at evidence, not opinions
- Compare four choices: continue, cut, re-plan or stop
- Write a one-page recovery plan with a new approved baseline
- Hold a go-live rule when people want to bend it

## In short

A red project is a project that will miss its date, budget or quality, and everybody will feel it. The rescue has a fixed order. Say it openly. Stop the damage. Let people from outside look at the evidence for a few days. Then choose with the client: continue, cut, re-plan or stop. Write a new plan, get it approved, and measure only finished work. Adding many people is rarely the first answer. Honest numbers and a smaller first delivery help more. A rescue does not bring back the old date. It brings back control and trust.

## The story

Harbor & Pine, an asset manager on the US west coast, needs its reports by 6:00 in the morning Pacific time. After the first morning reports, NeemTree gets a second project there: replace the old system for risk reports. The plan: 24 reports in 26 weeks, with a team of 14 (numbers of the story).

Every Friday the status says green. In week 17 it says: "17 of 24 reports done."

On Thursday of week 18, the team runs the first full rehearsal with real data. The pack of reports is ready at 8:40, not 6:00. In several reports, the numbers differ from the old system.

John, head of investment operations, calls. Arjun, the architect, and Mohan, the project manager, are on the line. So is Anita, NeemTree's head of delivery.

"Last Friday you told me 71 per cent," says John. "What can I use tomorrow?"

Mohan looks at the list. "Seventeen reports are built."

"That was not my question."

There is a pause. Arjun answers. "Eight. Your team has accepted eight. Nine more are built, but nobody has proved the numbers. Seven are not finished."

"So you're at one third. And who knew this?"

Nobody lied. The testers had written it in their notes, twice. The status report only had a column for "done", and "done" meant "built".

Anita speaks last. "John, this project is red, and we should have told you earlier. The old system stays on, so tomorrow's reports are safe. You'll have one page from me within 24 hours. In two weeks you'll have choices with numbers. I won't give you a new date today, because it would be a guess."

John is quiet. "Fine. One page. Tomorrow."

## Words you need

| Word | Simple meaning |
|---|---|
| Red project | A project that can't reach its goal with the current plan |
| Stabilise | Stop the situation from getting worse |
| Assessment | A short, independent check of the real state |
| Evidence | Something you can see or run, not an opinion |
| Baseline | The approved plan that you measure against |
| Rehearsal | A full practice run before go-live |
| Parallel run | Old and new system work side by side, and you compare them |
| Wave | A group of features that goes live together |
| Exit rule | A condition, agreed early, that must be true before the next step |
| Watermelon status | Green outside, red inside |

## Key takeaways

- Say "red" on the day you know it, with facts and the time of your next message.
- Protect the daily business first. The new plan comes later.
- Count only what the client has accepted.
- Cut scope with the client, and check each cut with compliance.
- A new plan needs a new approval. Without it, you are only late.

## The order of a rescue

John wants to begin with the new plan. "First we must know what we have," says Arjun. So the choice comes after two weeks, not on the first day. The order is common working advice, not a law.

```mermaid
flowchart TB
  A["Week 0 · Say it<br/>Facts, impact, next message"]
  B["Week 1 · Stabilise<br/>Protect the business, stop new work"]
  C["Week 2 · Assess<br/>Outside eyes, evidence only"]
  D{"Choose with the client"}
  E["Week 3 · New baseline<br/>Approved in writing"]
  F["Weeks 4 and later · Deliver in waves<br/>Track accepted work"]
  G["Stop in good order<br/>Keep what is useful"]
  A --> B --> C --> D
  D -->|"continue, cut or re-plan"| E --> F
  D -->|"stop"| G
```

- Steps 1 and 2 take days, not weeks.
- The choice belongs to the client. You bring the options and a recommendation. For example, you may advise to drop a report, and the client keeps it.
- "Stop" is a real option. Leave it in, or nobody will believe your numbers.

## Week 1: say it and stop the damage

Anita's page arrives on Friday. You can copy its form:

> **Subject: Morning reports project is red: facts and next steps**
>
> **What we know.** 8 of 24 reports are accepted. 9 are built but not proved. 7 are not finished. In the rehearsal the pack was ready at 8:40, not 6:00.
>
> **What it means.** We don't expect to go live in week 26 with all reports.
>
> **What is safe.** The old system still makes your daily reports. We will not touch it.
>
> **What we do now.** We stop new features. Two colleagues from outside the project check the real state next week.
>
> **What we need from you.** One person who can decide about report priorities, for 30 minutes a day.
>
> **Next message.** Tuesday, even if there is little news.

"There's nothing about money in it," says Mohan. "That's a separate talk," says Anita. Ask your contracts or legal people before you write about fault or cost, and check if the contract asks for a formal notice.

Inside the team, Mohan does four things on Monday:

1. Stops the start of new reports.
2. Puts all open work in one list, with one owner for each line.
3. Cancels weekend work. Tired people make new mistakes.
4. Tells the team: "Nobody here will be punished for bad news. I need it early."

> **Limit:** if the business is damaged today, for example wrong numbers have already gone out, treat it as an incident first. Repair and inform. The assessment can wait two days.

### Decision point 1: ten more developers

> **Mini-challenge:** on Tuesday, NeemTree's management offers ten more developers from next week. John likes the idea. Do you say yes?

<details><summary>Answer</summary>

Not to ten. New people need time to learn, and the people who teach them are the ones you need most. For example, somebody asks how the old system rounds a number. Your best expert explains it for an hour, and a report waits. A team of 14 has 91 possible pairs of people who may need to talk. A team of 24 has 276.

This is the idea of **Brooks's law** (1975): adding people to a late software project makes it later. Brooks himself called it a strong simplification, so use it as a warning, not as a formula.

Arjun asks for two people with a clear job. One already knows the outside data platform. The other compares numbers between the old and the new system. Both can work alone after a few days.

Say it like this: "Thank you, I'll take two now. If the assessment shows work that new people can do alone, I'll ask for more."

</details>

## Week 2: look at evidence, not opinions

Two people from another NeemTree project get five days. They don't look for a guilty person. They ask the same questions about each of the 24 reports.

| Question | Good evidence | Not evidence |
|---|---|---|
| Does it run with full data? | A log of last night's run | "It worked on my machine" |
| Are the numbers right? | A comparison with the old system | "The logic is simple" |
| Has the client accepted it? | A name and a date | "They saw a demo" |
| Is it fast enough? | The finish time in the full run | The time of one report alone |

They also talk to 12 people, alone, for 20 minutes each. The best question is: "What worries you that is not in the status report?" One tester answers at once: "Nobody has asked me that since we started."

On Friday they present five findings:

1. **"Done" meant "built".** The status was not a lie, but it measured the wrong thing.
2. **Hidden rules.** The old system changes some numbers with rules that nobody had written down.
3. **One long queue.** All reports run one after another. One slow report delays all others.
4. **Lost warnings.** The testers warned twice. The notes never reached the steering meeting.
5. **Too little review time.** Harbor & Pine had planned only two hours a week to accept reports.

Findings 1, 3 and 4 are NeemTree's work. Finding 5 is on the client's side. Finding 2 belongs to both. Say it as calmly as that.

"What kind of hidden rule?" asks John.

"For example, the old system always rounds one fee down," says Arjun. "Nobody here knows why."

A green report that hides a red project is common. One study looked at records of 56 software project managers. Their status reports were biased 60 per cent of the time, more often too positive than too negative.

> **Limit:** a one-week assessment finds the big causes, not every defect. Present it with your level of confidence: "We are sure about the queue. We expect more hidden rules."

## Week 3: choose and get a new baseline

First comes a forecast from real pace. Harbor & Pine began to accept reports in week 11. In the first four weeks they accepted 3, in the next four weeks 5. That is 0.75 to 1.25 reports a week.

16 reports are open. 16 ÷ 1.25 is about 13 weeks. 16 ÷ 0.75 is about 22 weeks. Rescue week 3 is project week 21. So "everything, as planned" ends between project week 34 and week 43.

Then Divya, the product owner on NeemTree's side, sits down with John's team. For each report they ask: "What happens if it comes at noon?" About one of them, somebody says: "Then I'd finally have time to read it."

- **9 reports** are needed by 6:00. Traders use them before the market opens. 5 of them are already accepted.
- **11 reports** can come later in the day. 3 of them are already accepted.
- **4 reports** were not opened by anybody in the last 60 days.

Before anyone deletes the last four, Divya shows them to Sarah from compliance.

"Nobody opens this one," says Divya.

"I do," says Sarah. "Once a year, for the yearly check."

So it stays: 9 early reports, 12 later ones, and 3 to retire.

Now the same calculation for each group, in full weeks from project week 21:

- **Early:** 4 are open. That takes 4 to 6 weeks, plus 2 weeks of parallel run. The result is week 27 to 29.
- **Later:** 9 are open. That takes 8 to 12 weeks after the last early report is accepted. The result is week 33 to 39.

### Decision point 2: which way?

Here are the options that Arjun and Mohan bring to the meeting.

| Option | Result | Risk |
|---|---|---|
| Continue as planned | All 24 reports between project weeks 34 and 43 | John waits for the most important ones too |
| Cut and deliver in waves | 9 early reports first, 12 others later, 3 retired | Two systems run side by side for months |
| Re-plan all with more people | Perhaps faster at the end | Slower first, and the hidden rules stay hidden |
| Stop | The old system stays | Its support ends in project week 30 |

> **Mini-challenge:** John says: "I want all 24, and I want week 26." Which option do you recommend, and what do you say?

<details><summary>Answer</summary>

Recommend the waves. The value is in the 9 early reports, and only 4 of them are open.

"I understand the wish. I can't promise it, and a promise would hurt you more than a no. What I can show you: the nine reports that you need at 6:00, between project weeks 27 and 29. The other twelve follow between weeks 33 and 39. For that, the old system must get longer support. Can we decide that today?"

It is a cut and a new plan together. That is normal. The weak answer is to accept week 26 and hope.

</details>

For your own project, ask these questions from the top. It's tempting to start with the third one.

```mermaid
flowchart TB
  Q1{"Is the goal still worth it for the client?"}
  Q2{"Is there a smaller part with most of the value?"}
  Q3{"Can the same team do it with a new plan?"}
  S["Stop in good order"]
  W["Cut and deliver in waves"]
  R["Re-plan and approve again"]
  T["Change team, supplier or design first"]
  Q1 -->|"no"| S
  Q1 -->|"yes"| Q2
  Q2 -->|"yes"| W
  Q2 -->|"no"| Q3
  Q3 -->|"yes"| R
  Q3 -->|"no"| T
```

John agrees and extends the support of the old system. The new plan is signed on Friday. From this day, status is measured against it. The old plan stays in the files, so nobody can say that the delay never happened.

## Weeks 4 to 10: deliver, prove, hold the line

The team changes three habits:

- **Done** now means: runs with full data, matches the old system or has an explained difference (for example, the rounded fee), and is accepted by a named person.
- **Status** has one main number: accepted reports. The testers write their own line, and nobody edits it. For example: "Numbers right, but one report was slow on two nights."
- **Review time** at Harbor & Pine goes from two hours a week to 30 minutes every day.

In week 5 a report fails again. The outside platform sends corrected prices later in the night, and the old system always waited for them.

"Why did nobody tell us?" asks Mohan.

John thinks about it. "Because we thought you knew. It has always done that."

The team now writes each hidden rule in one list, and John's team signs it.

By the end of week 6, all 9 early reports are accepted. The long queue is gone too: the early reports start first, and several run at the same time.

In week 7 the parallel run starts. The exit rule was signed in week 3: ten good mornings in a row, and one morning with month-end volume. "Good" means ready by 6:00 and all numbers explained.

### Decision point 3: twelve minutes

Seven mornings are good. The eighth, on Wednesday of week 8, is month-end. The numbers are right, but the pack is ready at 6:12.

> **Mini-challenge:** John's manager says: "Twelve minutes, once a month. Go live on Monday, as planned." The team is tired and would love to agree. What do you do?

<details><summary>Answer</summary>

Keep the rule. It was agreed when everybody was calm, for exactly this moment. Month-end is the day when a late report hurts most.

Tell John the same day: "The numbers are right. The time is not. We fix it tomorrow, test it with the month-end file, and count ten mornings again from Friday. If they are good, you go live on Monday of week 11. That is still inside the range we gave you. Until then, the old system makes your reports."

If the client's owner wants to take the risk, they may. It is their business. Then write down who decided, why, and how you go back to the old system.

</details>

The team fixes it on Thursday. A test with the month-end file ends at 5:41. The count starts again on Friday. On Thursday of week 10, the tenth good morning is there. The 9 early reports go live on Monday of week 11, which is project week 29.

> **Limit:** a strict exit rule needs a safe fallback. Here the old system still runs, so waiting is cheap. If waiting is dangerous, compare the two risks openly.

## Compare with two public failures

These two are real and well documented. They are much bigger than our story, so compare the pattern and not the size.

**HealthCare.gov, United States, 2013.** This was the government's website for buying health insurance. The report of the Inspector General (2016) says:

- The agency received 18 documented warnings between July 2011 and July 2013. No clear leader owned the whole project.
- Two months before the launch, 60 more people from the agency joined the 51 who were there. Some said it felt too late, because there was so much to learn.
- A complete test from end to end never happened before launch. Still, nobody in the leadership seriously discussed a later date.
- On the first day, six people managed to choose a plan.
- Then the rescue: one team of staff and contractors without company borders, one command centre, new monitoring and smaller scope. One company got the job to coordinate all suppliers (systems integrator). They repaired the code and did not start again.
- In early November, the site worked 42 per cent of the time. At the end of the month it was over 90 per cent.

"They had no full rehearsal," says Arjun. "We had one."

"In week 18," says Mohan. "That was luck, not a plan."

**Phoenix, the pay system of the Canadian government, 2016.** A committee of the parliament reported on the Auditor General's findings:

- Of 111 functions that the auditors checked, 30 were not in the system at the start.
- Of the other 81, 20 per cent failed tests before the start, and they were not tested again.
- The pilot was cancelled in June 2015 because of major defects.
- An outside adviser recommended a gradual start with the old system in parallel. That was not done.
- The decision to go live was not documented.
- On 30 September 2025, 233,653 pay transactions were still waiting. This number is from an audit report of 2026.

John reads the line about the missing document twice. "Our decision will be on paper," says John. "With my name under it."

For each row, ask what your own project would answer today.

| Question | Harbor & Pine | HealthCare.gov | Phoenix |
|---|---|---|---|
| Were there warnings? | Yes, twice, lost in notes | Yes, 18 | Yes, from tests and an adviser |
| Full test before go-live? | Yes, and it failed in time | No | Failed tests were not repeated |
| Old way as a safety net? | Yes, parallel run | Paper forms by call centre | No parallel run |
| What turned it round? | Smaller first wave, honest count | One team, smaller scope, measuring | No quick turn: pay problems went on for years |

The difference is not cleverer people. Harbor & Pine had its bad day in a rehearsal, with the old system still on.

## Tell a failure story with your own part

In an interview, or after a hard project, someone may ask you about a failure. The listener wants to know one thing: do you see your own part, and do you act on it?

Think of a driver who scratches a car. "The wall was in a bad place" teaches nothing. "I didn't look in the mirror" does.

Choose the story first:

- It's real, and it had a cost for other people.
- It includes a decision that was yours. Bad luck alone isn't enough.
- It's finished, so you can say what happened next.
- It names no secrets, and it blames no person or vendor.

A small mistake that you repaired well is safe, but it may show little judgment. A bigger one shows more, if you can tell it calmly and say what changed.

Then tell it in this order:

| Step | What you say |
|---|---|
| What failed | One sentence, with no excuse first |
| The early sign | What you could see, and in which week |
| Why nobody acted | The real reason, including yours |
| The cost | Time, trust, money or people |
| Now | What you look at or do today to see it earlier |

Watch your words. Use "we" for the work and for success. Use "I" for your own decision: "I saw the late test data in week 3, and I didn't raise it." Don't take all the blame either. That sounds false, and it hides how the system let it happen.

For example, say this about an invented report project: "We reported green while no full test had run. I accepted a count of finished reports as proof. Now I ask for one full run early." The details are for illustration.

The common mistake is a story that ends well because you saved everybody. The listener asked for a failure.

## A worked example

This is the recovery plan that John signed in week 3. Copy the form and fill in your own facts.

| Part | Content |
|---|---|
| Goal | 9 early reports by 6:00 every working day, then 12 others |
| Out of scope | 3 reports, retired after a check by compliance |
| Wave 1 | Live between project weeks 27 and 29 |
| Wave 2 | Complete between project weeks 33 and 39 |
| Why a range? | Based on 0.75 to 1.25 accepted reports a week |
| Exit rule | Ten good mornings in a row and one month-end volume |
| Fallback | Old system, support extended |
| Owners | John: priorities and go-live. Sarah: compliance check. Mohan: plan. Arjun: design and numbers |
| Status | Accepted reports, every Friday, plus the testers' own line |
| Warning signs | Fewer than 3 accepted reports in four weeks, or a new hidden rule |

**The result.** Wave 1 went live in project week 29. The last report was accepted in week 35. Both were inside the range.

**The cost.** The first plan was 26 weeks × 70 person-days = 1,820. The real sum:

- Before the rescue: 18 weeks × 70 = 1,260
- Rescue weeks 1 to 10, 16 people: 10 × 80 = 800
- Rescue weeks 11 to 17, 10 people: 7 × 50 = 350
- Total: 2,410, which is 590 more than planned, or about 32 per cent

NeemTree paid for 410 of these days, because the wrong "done" was its own mistake. Harbor & Pine accepted 180 days as a change, for the rules that no document had shown.

**What a plan can't repair.** The project ended nine weeks after the first plan. The tester who had warned twice asked to move to another project. Mohan says: "We repaired the plan faster than we repaired that." And John now asks for evidence every Friday. That is fair.

## What goes wrong

This table now hangs next to the team's door. "I've made three of these mistakes myself," Mohan tells each new colleague. "Ask me which ones."

| Mistake | What you see | What to do |
|---|---|---|
| A new date on the first day | It moves again two weeks later | Promise the next message, not the date |
| Looking for the guilty person | People hide problems | Ask what happened, not who did it |
| Many new people at once | Experts teach and don't build | Take a few, with separate work |
| Everything has priority one | Nothing gets finished | Ask what happens if it comes later |
| Silent cuts | The client finds a missing report | List all cuts, get a name and a date |
| Old baseline stays | The project looks red for ever | Approve a new one, keep the old in the files |
| Bending the exit rule | The first month-end fails | Fix, count again, tell the client today |

## Say it in an interview

**"Tell me how you would take over a failing project."**

"First I protect the business: what must keep working tomorrow? Then I tell the client the facts and when they will hear from me again, without a new date. In the first two weeks I look at evidence. What runs, what is tested, what has the client accepted? Then I bring options with ranges: continue, cut, re-plan or stop. After the choice we approve a new baseline. From then on I report only accepted work."

Put your own example here: a project that you joined late, and the first fact that changed the plan.

**"Would you add people to a late project?"**

"Sometimes, but not many and not first. New people need help from the experts, so the team gets slower before it gets faster. I look for work that someone can do alone after a few days, like testing or a separate part. I also ask what I can take away from the team: meetings, other tasks, low-value scope. Often that helps sooner than ten new names."

Put your own example here: a time when you added one right person, or refused extra people.

**"When would you recommend to stop a project?"**

"When the goal is no longer worth the money that is still needed. I ignore what we have already spent, because nobody gets it back. I compare the cost to finish with the value that remains. If stopping is better, I say so and show how to do it in good order: what we keep, what we document, who must know. It's a hard talk, but clients remember who was honest."

Put your own example here: a feature or project that was stopped, and what was saved.

## Check your understanding

**1. Why was the status green when the project was red?**

<details><summary>Answer</summary>

The report counted built reports as done: 17 of 24. Only 8 were accepted. The measure was wrong, so the colour was wrong.

</details>

**2. Why does Anita give no new date on the first day?**

<details><summary>Answer</summary>

She doesn't know the real state yet. A second broken date costs more trust than an honest "in two weeks you'll have choices with numbers".

</details>

**3. Why did they ask compliance before they retired four reports?**

<details><summary>Answer</summary>

Nobody had opened them for 60 days, but that doesn't prove that nobody needs them. One was needed for a yearly check.

</details>

**4. What did our story have that Phoenix did not?**

<details><summary>Answer</summary>

A parallel run with the old system, and a written exit rule that was followed.

</details>

## Self-check

- What does "done" mean in my status report, and would the client agree?
- Which warning from a tester or developer did not reach the steering meeting this month?
- If the project had to deliver only one third, which third would it be?

## Sources

- [HealthCare.gov: Case Study of CMS Management of the Federal Marketplace](https://www.oversight.gov/sites/default/files/documents/reports/2017-09/oei-06-14-00350.pdf), Inspector General, US Department of Health and Human Services, 2016.
- [Report 53 on the Phoenix pay system](https://www.noscommunes.ca/documentviewer/en/42-1/PACP/report-53/page-18), Public Accounts Committee, House of Commons of Canada, 2018.
- [Modernizing the pay system](https://www.canada.ca/en/auditor-general/our-work/audit-reports/auditor-general-report-2026-modernizing-pay-system.html), Auditor General of Canada, 2026.
- [The Pitfalls of Project Status Reporting](https://sloanreview.mit.edu/article/the-pitfalls-of-project-status-reporting/), MIT Sloan Management Review, 2014.
- [Brooks's law](https://en.wikipedia.org/wiki/Brooks%27s_law), Wikipedia: a summary of *The Mythical Man-Month* (1975) and of its critics.

Related pages: [Status, risks, steering and change requests](#dl-governance), [Quality gates and release](#dl-release), [Difficult conversations](#daily-difficult-conversations) and [Six short case studies](#dl-cases).
