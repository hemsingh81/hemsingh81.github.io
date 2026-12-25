---
title: Ch 5 · Estimation: seven methods and when to use them
track: Winning the work
date: 2026-12-24
summary: Seven ways to estimate software work, shown on one small example so that you see how the answers differ. Then how to choose a method, avoid the usual traps and give a client an honest range.
---

Four people look at the same small page. The first says 20 days, the second 28, the third 38 and the fourth 60. All four are good at their job. Which number do you send to the client? After this page, you can find out why such numbers differ. And you can give an answer that is still true three months later.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between an estimate, a target and a promise
- Use seven estimation methods on the same piece of work
- Choose two methods that fit your situation
- Protect an estimate from the usual thinking mistakes
- Estimate data work and AI work, where most of the effort is hidden
- Give a client a range that they can use for a decision

## In short

An estimate is a prediction, not a promise. No method is right alone. Each one looks at the work from one side: a past job, the opinion of experts, a list of parts, a size, or the speed of a team.

So use **two methods that work differently**, and compare them. If they agree, you can trust the number more. If they don't, one of them saw something that the other missed. Find out what it is. Then give the client a **range**, the **reason for the high end**, and the **date when you will know more**. Never give one bare number.

## The story

It is Tuesday, four in the afternoon. Harbor & Pine wants a new page. Before a report goes to investors, somebody from compliance must approve it. Sarah, the head of compliance, asked for it this morning.

Sandeep, head of sales, comes to Arjun's desk. "John needs a number by five. Just a rough one."

Arjun asks four colleagues, one by one. "How many person-days for the approval page?"

- Amit: "Twenty."
- Karan: "Twenty-eight."
- Anjali: "Thirty-eight."
- Swati: "Sixty."

Sandeep looks at the list. "This is the same page! Shall I take the average?"

"No," says Arjun. "First I want to know what each of them counted."

Amit counted only his own code. Karan added the screens. Anjali added the audit log, a list of who approved what and when. Swati added the tests with Sarah's team, two rounds of comments and the first weeks after the release.

"So who is right?" asks Sandeep.

"Everybody. They answered four different questions."

Sandeep is quiet for a moment. "Last year I took the lowest number for a page like this. We worked three weekends."

"I remember," says Arjun. "Tell John that he gets a range tomorrow at noon."

John writes back: "Tomorrow is fine."

The rest of this page is that evening. (Numbers of the story.)

## Words you need

| Word | Simple meaning |
|---|---|
| Person-day | One person who works for one day |
| Effort | The work, in person-days |
| Estimate | A prediction of effort or duration |
| Work breakdown | A list of all parts of the work |
| Velocity | Story points that one team finishes in one sprint |
| Monte Carlo | Let a computer play the project thousands of times and count the results |
| Reference class | A group of similar jobs that are already finished |
| Anchor | A first number that pulls all later numbers towards it |

## Key takeaways

- Ask first **what is included**. Most differences come from there.
- Use **two different methods** and explain the gap.
- The sum of the "likely" numbers is **too low**, because work can be much later but only a little earlier.
- Estimate **before** you hear the client's budget.
- Give a range, the reason for the high end, and a date for a better number.

## Estimate, target and promise

"John has a number in mind, we have a number, and the contract needs a number," says Sandeep. "Isn't that all the same?" It isn't. Look at who owns each one.

| Word | Question it answers | Who owns it | Example |
|---|---|---|---|
| Estimate | What will probably happen? | The people who do the work | "44 to 62 person-days" |
| Target | What do we want? | The client or the business | "Before the end of March" |
| Commitment | What do we promise? | The person who signs | "Live on 27 March, with these three functions" |

When somebody asks for "an estimate", they often mean a target or a promise. For example, "Can you estimate if we make it by March?" is a target with a question mark. So ask, word for word:

> "Do you need a prediction, or a date that I promise? I can give you the prediction tomorrow. For a promise I need to know what we may leave out."

You can negotiate the target and the promise. The estimate changes only when the work changes, the team changes or you learn something new.

> **Limit:** for very small work, a formal estimate costs more than it brings. If a change takes less than two days, for example a new text on a button, do it and write down the time.

## Seven methods, one example

All seven methods now look at the same approval page. The scope is the same each time: from the first talk with compliance to the end of the second week after release.

### Method 1: Comparison with a finished job

You take a similar finished job and correct for the differences. This is also called **analogy**.

- The old exceptions page took 34 person-days, with everything.
- The new page is about 20% larger: 34 × 1.2 = 40.8.
- The audit log is new: plus 5 days.
- Result: **46 person-days**.

It's fast, and the old job already includes the hidden work. But it needs a real past number. "About a month, I think" is a memory, and memories are always faster than projects.

### Method 2: A panel of experts

Experts estimate alone, then talk, then estimate again. The best-known form is **Wideband Delphi**, by Barry Boehm and John Farquhar in the 1970s.

- Round 1: 20, 28, 38 and 60.
- They talk about the reasons for the lowest and the highest number.
- Round 2: 36, 40, 42 and 48.
- Result: **41 person-days** (the middle), from 36 to 48.

### Method 3: Work breakdown

You split the work, estimate each part and add. See the "likely" column in the next table. Result: **44 person-days**.

### Method 4: Three numbers for each part

For each part you give a low (a), a likely (m) and a high number (b). The **PERT** formula gives the likely number more weight:

- Expected = (a + 4m + b) ÷ 6
- Spread (standard deviation) = (b − a) ÷ 6

"Why is 'high' so far away and 'low' so near?" asks Sandeep.

"Take the sending step," says Amit. "I say 6 days. If all goes well, I save two. If the test access comes late, I lose nine."

You see it in the fifth line. All numbers are person-days.

| Part | Low | Likely | High | Expected |
|---|---|---|---|---|
| Talks with compliance, rules, screens | 4 | 5 | 9 | 5.5 |
| Page with list and details | 5 | 7 | 11 | 7.3 |
| Approve, reject, comment, second person | 5 | 8 | 15 | 8.7 |
| Audit log that nobody can change | 3 | 4 | 8 | 4.5 |
| Link to the report run and the sending step | 4 | 6 | 15 | 7.2 |
| Rights and sign-in | 2 | 3 | 6 | 3.3 |
| Tests, also with compliance | 5 | 7 | 12 | 7.5 |
| Release, guide, first two weeks | 3 | 4 | 7 | 4.3 |
| **Sum** | 31 | **44** | 83 | **48.3** |

Result: **48 person-days**. It's more than method 3, because every part has this long high side. The next chapter does this with a whole project: [One estimate from start to end](#win-estimate-case).

### Method 5: Function points

**Function points** measure the size of what the user gets, not the code. You count five kinds of things and multiply each by a weight. These are the weights of the IFPUG method for items of average difficulty.

| What you count | Number | Weight | Points |
|---|---|---|---|
| Inputs (approve, reject, name a second person) | 3 | 4 | 12 |
| Outputs (audit report, message by e-mail) | 2 | 5 | 10 |
| Questions to the system (list, details, history) | 3 | 4 | 12 |
| Own data groups (approval, audit log) | 2 | 10 | 20 |
| Data groups of other systems (report run) | 1 | 7 | 7 |
| **Sum** | | | **61** |

NeemTree's own past shows 6.5 hours for each point. So 61 × 6.5 = 396.5 hours, and with 8 hours a day that is **50 person-days**.

"I found a list with 5 hours for each point," says Karan. "Then it's only 38 days!"

"And I found one with 8," says Anjali. "Then it's 61. Shall we keep looking until we like the number?"

The size is a count, but the days come from **your own** history.

### Method 6: Story points and velocity

The team compares user stories: "This one is twice as big as that one." In **planning poker**, everybody shows a card at the same moment, so no first number pulls the others. For example, Amit shows a 2 and Swati an 8 for the same story. Now they talk about the tests, and that talk is the real result.

- The page has eight stories with 28 points in total.
- The team finishes about 26 points in a sprint, and one sprint costs 45 person-days.
- 28 ÷ 26 × 45 = **48 person-days**.

Points belong to one team. UK government guidance says that story points are not the same as person-days. So use this sum only for your own planning, not to compare teams.

### Method 7: Throughput and Monte Carlo

Amit and Karan work as a pair. In the last 12 weeks they finished 2, 3, 1, 4, 2, 3, 0, 3, 2, 4, 2 and 3 items. The new page has 11 items.

One week has a zero. That was a real week too, so it stays in. A small program picks random past weeks until 11 items are done. It repeats this 20,000 times and counts the weeks:

- Done within 4 weeks: 37% of the runs
- Within 5 weeks: 74%
- Within 6 weeks: 92%

"So I tell John five weeks," says Sandeep.

"Then in 26 of 100 cases you must call again and explain," says Arjun. "With six weeks, in 8."

Result: **5 to 6 weeks** for two people. That is 50 to 60 person-days. It answers "when?", not "how much?", and it needs a stable team and similar work.

> **Mini-challenge:** method 7 needs the last 12 weeks. Your team is new and has only two weeks of data. What do you do?

<details><summary>Answer</summary>

Two weeks tell you almost nothing. Start with comparison and work breakdown. Collect the finished items each week, and switch when you have about two months.

</details>

## Read the seven answers

Don't look for the best number here. Read the last column first: each method is blind in one place.

| Method | Answer in person-days | What it sees well | What it doesn't see |
|---|---|---|---|
| 1 Comparison | 46 | Hidden work of a real job | What is new this time |
| 2 Panel | 41 (36 to 48) | Different views and risks | Shared blind spots |
| 3 Work breakdown | 44 | Every named part | Parts that nobody named |
| 4 Three numbers | 48 | Parts that can go wrong | Parts that go wrong together |
| 5 Function points | 50 | Size, without opinions | Hard rules inside, old systems |
| 6 Story points | 48 | This team's real speed | Another team, other work |
| 7 Throughput | 50 to 60 (5 to 6 weeks) | Real life: illness, waiting, small jobs | Work of a new kind |

Six methods give 41 to 50. On Tuesday the numbers went from 20 to 60. Now everybody counts the same scope.

"Wonderful," says Sandeep. "They agree. Can I go home?"

"One question first," says Arjun. "How did our last twelve jobs of this kind end?"

People plan too short, even when similar jobs took longer. This is the **planning fallacy**. In a study from 1994, students expected about 34 days for their thesis and needed more than 55.

The cure is a **reference class**: a group of similar finished jobs. NeemTree has 12 of them. This is the real effort divided by the estimate:

`0.9 · 1.0 · 1.0 · 1.05 · 1.1 · 1.15 · 1.15 · 1.2 · 1.3 · 1.4 · 1.55 · 2.1`

Everybody looks at the last number, and Amit looks at the ceiling. "That one had a good reason," says Amit. They all have one. That's why the job stays in the list.

- The middle is 1.15. So 44 × 1.15 = **51 days**.
- 10 of 12 jobs stayed at 1.4 or below. So 44 × 1.4 = **62 days**.

> **Limit:** 12 jobs are few, and "similar" is a choice. Write down which jobs you took. If you pick only the good ones, the check is worthless.

## Choose the method that fits

Start with what you know today, not with the method that you like. For example, Sandeep at five o'clock on Tuesday had only an idea. So the first path was the right one. Then add a second method of another kind.

```mermaid
flowchart TB
  Q1{"What do you know today?"}
  Q1 -->|"Only an idea"| A["S, M, L sizes and<br/>comparison with a finished job"]
  Q1 -->|"A list of requirements"| Q2{"Do you need a price<br/>for a contract?"}
  Q2 -->|"Yes"| B["Work breakdown<br/>with three numbers"]
  Q2 -->|"No, only a plan"| C["Expert panel or<br/>planning poker"]
  Q1 -->|"The team already works"| D["Throughput and<br/>Monte Carlo"]
  A --> E["Check with a<br/>reference class"]
  B --> E
  C --> E
  D --> E
  E --> F["Range, reason,<br/>next better number"]
```

- An early idea gets only a rough size: S, M or L.
- A bid with a price needs parts, because the client and your reviewers will ask.

| Situation | First method | Second method |
|---|---|---|
| Sales asks before a first meeting | Comparison | S, M, L sizes by two people |
| RFP with a fixed price | Work breakdown with three numbers | Comparison or reference class |
| Clear functions and years of own data | Function points | Work breakdown |
| "When is the backlog finished?" | Throughput and Monte Carlo | Panel on the largest items |

Some people say that you shouldn't estimate at all (**NoEstimates**). Small items and real progress data are a good idea. But a bid needs a number before the work starts.

## Protect the estimate from people

The formula is rarely the problem. These four habits are.

**1. The first number wins.** This is called **anchoring**. In a study from 2004, the client's expectation changed the estimates of professionals. They knew that the client couldn't judge the effort. Many denied the influence. So estimate first, and hear the budget later.

**2. The loudest person wins.** Let everybody write a number before anybody speaks.

**3. Hidden extra days.** Three people each add 20% in secret. For example, 10 days become more than 17, and nobody can say what the extra days are for. Show the reserve as its own line, with the risk that it pays for.

**4. One person estimates for another.** Ask the people who will do the work, or two people who did such work before.

The panel protects against the first two. This is one round:

```mermaid
sequenceDiagram
  participant L as Arjun, leads
  participant T as Four experts
  L->>T: Scope, what is in and what is out
  T-->>L: One number each, in secret
  L->>T: Shows all numbers without names
  T->>T: Lowest and highest explain why
  T-->>L: Second number each, in secret
  L->>L: Writes the range and every new assumption
```

Nobody hears a number before giving their own. The output is a range **and** a list of assumptions.

> **Mini-challenge:** Sandeep opens the meeting with: "John has about 25 days in mind. What do you think?" What do you do?

<details><summary>Answer</summary>

The anchor is set for everybody in the room. Stop this question here. Use the breakdown and the comparison, or ask two people who were not there. Agree with Sandeep that next time the budget comes after round 2.

</details>

## Work that hides its effort

Two kinds of work are often estimated too low: data and AI.

**Data and connections to other systems.** "The link to the report run is one small arrow," says Karan. "How long can an arrow take?"

"Writing it: four days," says Amit. "Getting the password for the test system: two weeks."

So the effort sits in bad data, missing access and other people's calendars. Do three things in advance:

1. Count the connections. Each one gets its own three numbers.
2. Ask for a sample of the real data, and look at it for one day.
3. Plan trial runs of the data move.

**AI work.** Estimate also the test set, tuning, safety checks, review by people, and the running cost (tokens × requests × repeats). For example, you test the same 50 questions after every change, and you pay for them every time. Offer a short trial with a fixed end, and promise no accuracy before it. See [turning ideas into client projects](#daily-client-ideas-to-projects).

**Work with AI tools.** The research group METR measured experienced developers. In early 2025 they were 19% slower with AI. Later results point to faster work, but they are uncertain. Measure your own team before you lower an estimate.

## Contingency is open, padding is hidden

Both add time to an estimate, but they behave very differently. Padding is extra time that someone hides inside a task. Contingency is extra time shown on its own line, linked to risks that you can name.

Padding grows in layers. A developer adds some, the lead adds more, and the manager cuts a flat share because "there's always fat". Nobody knows what's left. Spare time inside tasks also tends to get used, so it seldom protects the later risk.

With contingency, you estimate each task honestly and then price the risks. This example is for illustration.

| Risk | Chance | Extra days | Expected days |
|---|---|---|---|
| Old data is messy | 50% | 30 | 15 |
| A partner system is late | 25% | 20 | 5 |
| Contingency line | | | 20 |

The 20 days is an average across the risks, not enough if both happen in full. That would take 50. So say which case your number covers.

Set a rule for using it: who can release days, for which risk, and where it's written down. Management reserve is a third thing. It covers surprises that nobody listed, and senior leaders usually hold it. Ask your company how it uses these words.

**How to see that it works.** Track how much contingency is left against how much work is left. If half is gone after a tenth of the project, act now. When a risk can no longer happen, give its days back openly. That builds trust for your next estimate. If someone asks you to "just add 30%", ask which risks it's for.

## Give a range and say what it means

Copy this template.

```text
ESTIMATE for: ______________________   Date: __________  By: __________
Scope in:      ________________________________________________
Scope out:     ________________________________________________
Methods used:  1) ______________  2) ______________
Range:         low ______  likely ______  high ______  person-days
High end if:   ________________________________________________
Assumptions:   ________________________________________________
Better number: on __________ after ______________________________
```

Say this when you present it:

> "Most likely 9 months. It can be 8 to 12. The high end happens if the old data is poor. After four weeks of discovery I'll give you a smaller range."

If the buyer needs one number, say:

> "For your budget, take the high one. For your calendar, plan the likely one and keep the rest as a reserve."

## A worked example

It is Wednesday, noon. This is Arjun's message to John at Harbor & Pine.

> **Subject: Approval page for reports: 44 to 62 person-days**
>
> John, here is the estimate that I promised.
>
> **What you get:** a page where compliance approves or rejects a report. Also a second person for special cases, an audit log, tests with Sarah's team, and our help in the first two weeks.
>
> **What is not included:** approval on a phone, and changes to the reports themselves.
>
> **Effort:** most likely about 50 person-days, between 44 and 62.
> **Calendar:** two developers with help from testing, five to six weeks from the start.
>
> **When it would be the high end:** the sending step belongs to your outside platform. If we get no test access in week 1, we lose about a week.
>
> **How we got it:** we listed eight parts and compared the sum with 12 similar finished jobs.
>
> **What I need from you:** test access for the sending step, and one hour a week with Sarah.
>
> **Next number:** at the end of week 2 I'll send a smaller range.

John replies in ten minutes: "Clear. Go ahead. Access is ordered."

**What really happened.** The page took **53 person-days** (numbers of the story). That is inside the range, but 3 days above the middle. The panel's 41 was too low by 12. All four experts had forgotten the same thing: Sarah's team wanted a monthly list of all approvals for the auditors.

**The list that nobody knew.** The 12 finished jobs were in Arjun's own spreadsheet, and nobody else had ever seen it. Now each project writes down two numbers at its end: estimate and real effort.

## What goes wrong

| Mistake | What you see | What to do |
|---|---|---|
| Nobody says what is included | Numbers from 20 to 60 for one page | Write scope in and out before the first number |
| One number for the client | "But you said 40!" | Always a range with a reason |
| Only the coding is counted | Tests and release come as a surprise | Use a standard list of parts |
| Hours per point from the internet | A precise but wrong result | Use your own finished jobs |
| Estimate made to fit the budget | The team knows on day 1 that it will be late | Keep the estimate, change the scope |

## Say it in an interview

**1. "How do you estimate a project?"**

> "I start with the scope: what's in, and what's out. Then I use two methods that work differently. Usually it's a work breakdown with a low, likely and high number for each part, and a comparison with similar finished projects. If they don't agree, I look for the reason, because one of them saw something. I keep the risk reserve visible as its own line. The client gets a range, the reason for the high end, and a date when I'll have a better number."

Put your own example here: a project where two methods gave different answers, and what you found.

**2. "The client wants a number right now. What do you say?"**

> "I don't refuse, because the client has a decision to make. I ask what the number is for. If it's a rough budget, I compare it with a finished project and give a wide range. I say openly how wide it is. Then I offer a better number by a clear date, and I say what I need for it. What I don't do is give one exact figure, because people remember that figure and forget all my conditions."

Put your own example here: a time when a quick number came back to you later, or when a range helped.

**3. "Your estimate was wrong. What did you learn?"**

> "I first look where it was wrong, not only by how much. The coding parts are often close. The surprises sit in connections to other systems, in old data and in waiting for people. So I now ask for test access and a data sample before I estimate those parts. At the end of each project I write down the estimate and the real effort. That list makes my next estimate better than any formula could."

Put your own example here: a real miss with two numbers, the cause, and the habit that you changed.

## Check your understanding

**1. Four people give 20, 28, 38 and 60 days. What is your first question?**

<details><summary>Answer</summary>

"What did you include?" The difference often comes from different scope.

</details>

**2. Why is the PERT sum (48) higher than the sum of the likely numbers (44)?**

<details><summary>Answer</summary>

Each part can be a little faster, but much slower. PERT takes the long high side into account, and the likely number alone does not.

</details>

**3. Why can't you use another company's "hours per function point"?**

<details><summary>Answer</summary>

The hours depend on people, tools, rules and the kind of system. In our example, 5 or 8 hours for each point gives 38 or 61 days.

</details>

**4. The client's budget is lower than your estimate. What may change, and what not?**

<details><summary>Answer</summary>

The scope, the team or the date may change. Then you estimate again. For the same work and the same team, the estimate stays.

</details>

## Self-check

- For my last estimate, can I show in writing what was included and what was not?
- Do I have five finished jobs with estimate and real effort in one list?
- Which connection to another system in my current plan has no test access yet?

## Sources

- Steve McConnell, [17 Theses on Software Estimation](https://stevemcconnell.com/17-theses-software-estimation-expanded/): estimate, target and commitment
- [Wideband Delphi](https://en.wikipedia.org/wiki/Wideband_delphi), [Planning poker](https://en.wikipedia.org/wiki/Planning_poker), [Three-point estimation](https://en.wikipedia.org/wiki/Three-point_estimation), [Function point](https://en.wikipedia.org/wiki/Function_point) and [Planning fallacy](https://en.wikipedia.org/wiki/Planning_fallacy), Wikipedia
- [Function points cheat sheet](https://dvwl.github.io/software-effort-estimation-course/references/function-points-cheat-sheet.html): the table of weights
- Cabinet Office, UK, [Contracting for Agile](https://www.gov.uk/government/publications/the-digital-data-and-technology-playbook/contracting-for-agile-guidance-note-html), 2023
- Scrum.org, [Agile forecasting techniques](https://www.scrum.org/resources/blog/agile-forecasting-techniques-next-decade): throughput and Monte Carlo
- Bent Flyvbjerg, [From Nobel Prize to Project Management](https://arxiv.org/abs/1302.3642): reference class forecasting
- Shepperd, Mair and Jørgensen, [An Experimental Evaluation of a De-biasing Intervention](https://arxiv.org/abs/1804.03919), 2018: also describes the 2004 study on the client's expectation
- METR, [study of 2025](https://arxiv.org/abs/2507.09089) and [update of February 2026](https://metr.org/blog/2026-02-24-uplift-update)
