---
title: Ch 5 · Kanban and flow, support work beside project work
track: Running the project
date: 2026-12-24
summary: One team has daily support and a new project, and nothing gets finished. You learn to limit work in progress, sort urgent from loud, and give the client an honest forecast.
---

"It's only a small thing. Can you do it quickly?" A friendly sentence, and nobody wants to say no. When six people hear it every day, a whole project can stand still. After this page, you can run support and project work in one team, finish what you start, and give the client an honest forecast.

## Learning objectives

After reading this page, you'll be able to:

- Draw a board that shows how work really moves
- Set limits for work in progress and defend them
- Sort incoming work into four classes, so that "urgent" has a meaning
- Read four flow measures and use them in the daily meeting
- Give a client a forecast with a range and a probability

## In short

**Kanban** is a way to manage work as a flow. You show the work on a board, you limit how many items are open, and you finish before you start. This fits support, because nobody can plan next Tuesday's fault two weeks ahead. When support and project work share one team, put both on **one board**. Reserve a number of places for each. Allow one true emergency at a time. Then measure how long items take, and use those numbers for forecasts. The client sees less work started, and more work finished.

## The story

Harbor & Pine is an asset manager on the US west coast. Its reports must be ready by 6:00 in the morning, Pacific time. A team of six at NeemTree Digital keeps the reports running. The same six people build a new report portal.

On a Thursday evening in Jaipur, John, head of investment operations, joins the weekly call.

"The portal was 80% done four weeks ago," John says. "Today it's 80% done. What did I pay for?"

Mohan, the project manager, shares the board. It has 18 open cards. Every person has three.

"Everybody is very busy," says Mohan.

"I can see that," John answers. "I asked what is *finished*."

After the call, Anjali, a senior developer, explains her day. "At ten I opened the portal ticket. At eleven Suresh needed help with a slow report. At two John's analyst asked for a new column. She said it was urgent. At five I opened the portal ticket again, and I had to read my own code from the start."

Suresh, who looks after operations, adds: "Every request comes with the word urgent. So I do the one from the person who called last."

Arjun, the solution architect, counts the cards of the last four weeks. The team finished 24 items: 15 support items and 9 project items (numbers of the story). Nobody had told John that most of the team's finished work was support.

"We don't have a lazy team," Arjun says. "We have 18 open doors."

Mohan looks at the board. "Then which ones do we close?"

## Words you need

| Word | Simple meaning |
|---|---|
| Work item | One piece of work: a fault, a request, a story |
| WIP | Work in progress: items started but not finished |
| WIP limit | The highest number of open items that we allow |
| Throughput | How many items we finish in a week |
| Cycle time | Days from the start of an item to its finish |
| Work item age | Days since the start of an item that is still open |
| Pull | Take new work only when there is a free place |
| Class of service | A group of work with its own rule for speed |
| Expedite | A real emergency that goes before all other work |
| SLE | Service level expectation: a forecast with a time and a probability |
| Blocked | We can't continue, because we wait for somebody |

## Key takeaways

- Busy people are not the goal. **Finished work** is the goal.
- Put support and project work on **one board**, with places reserved for each.
- A WIP limit is a promise to finish before you start.
- "Urgent" needs a **rule**, not a loud voice.
- Forecast from your own finished items, and always say the probability.

## Show the real work on one board

The Kanban Guide of May 2025 names three practices: define and show the workflow, manage the items actively, and improve the workflow. Start with the first one.

Follow three real items from request to finish. Write down each place where an item *waited*, and show it on the board. For example, one small correction needed two hours of work and nine days of waiting.

"Nine days where?" asks Anjali.

Mohan points at the empty space between two columns. "There. It doesn't even have a name."

So the new board of the Harbor & Pine team gives each place a name, and most of them a number:

```mermaid
flowchart TB
  A["Requests<br/>no promise yet"] --> B["Next<br/>chosen with John, at most 5"]
  B --> C["Doing<br/>limit 4"]
  C --> D["Review<br/>limit 2"]
  D --> E["Test<br/>limit 2"]
  E --> F["Finished<br/>John can use it"]
  C -.-> X["Blocked<br/>stays in its column and counts"]
```

Three points matter here:

- The promise starts when an item leaves "Next". Before that it is only a wish.
- The clock runs from "Doing" to "Finished". The three limits add up to **8 open items**.
- A blocked item still uses a place. That's annoying, and it should be. So somebody will go and solve it.

**Everyday comparison:** think of a kitchen with four burners. A cook who puts ten pans on the floor "to start them" doesn't serve dinner earlier.

## Limit what is open

Why does a limit help? A simple relation, called **Little's law**, connects three averages:

> average open items = average items finished per week × average weeks per item

For our team before the change: 18 open items, 6 finished per week. So an item takes 18 ÷ 6 = **3 weeks** on average, even if the work itself needs two days. The rest is waiting.

How to choose the first limit:

1. Count the open items today.
2. Start with a little more than one item per person. Six people gave 8.
3. Don't throw work away. Finish or stop items until you are under the limit.
4. Look at it after three weeks, and change one number at a time, for example "Review" from 2 to 3.

On the second day, Anjali is free at three o'clock, and "Doing" is full.

"Am I on holiday now?" asks Anjali.

"Nearly," says Arjun. "Look to the right. There's a review that nobody has started."

That's the rule: when the column is full, you don't start something new. You help: review, test, or call the person who blocks an item.

Say this to a developer who wants to start one more item: *"Which open item can we finish today if you and I look at it together?"*

> **Limit:** Little's law joins *averages* in a system that is fairly stable. It doesn't prove that half the open items means double the output. In a week with a big incident, don't use it at all.

> **Mini-challenge:** a team has 12 open items and finishes 4 per week. How long does an item take on average? The team wants 2 weeks. What limit would you try first?

<details><summary>Answer</summary>

12 ÷ 4 = 3 weeks. For 2 weeks at the same speed: 4 × 2 = 8 open items. Try 8 and check that the team still finishes about 4 per week.

</details>

## Give urgent a rule

The glossary of Kanban University names four common classes of service. A class says how much a delay hurts. Here they are with our rules for Harbor & Pine:

| Class | When a delay hurts | Example | Our rule |
|---|---|---|---|
| **Expedite** | Now, and much | The 6:00 reports won't be ready | At most one. It may break the limit. We write down why |
| **Fixed date** | On one known day | A new rule applies from 1 April | Start early enough: date minus our usual time, minus a reserve |
| **Standard** | Slowly, every week | A new column in a report | First in, first out |
| **Intangible** | Unknown today, maybe a lot later | An old library must be updated | One place is always reserved |

Ask these questions in the same order each time:

```mermaid
flowchart TB
  Q1{"Is a client process stopped now,<br/>or will it stop before tomorrow?"}
  Q1 -->|yes| E["Expedite<br/>one at a time"]
  Q1 -->|no| Q2{"Is there a real date<br/>with a real cost after it?"}
  Q2 -->|yes| F["Fixed date<br/>write the date on the card"]
  Q2 -->|no| Q3{"Does somebody feel the delay<br/>in the next weeks?"}
  Q3 -->|yes| S["Standard<br/>first in, first out"]
  Q3 -->|no| I["Intangible<br/>one reserved place"]
```

The question for a client is short and polite: *"What happens on your side if we deliver this next Wednesday and not today?"* For example, one analyst answers: "Nothing. I only wanted to be sure that you read it." Then it's standard work.

> **Mini-challenge:** an analyst writes: "URGENT. The logo in the monthly report is the old one." The next monthly report goes out in 12 working days. Which class is it?

<details><summary>Answer</summary>

Fixed date. Nothing is stopped today, but there is a known day. Write the date on the card and start in time.

</details>

> **Limit:** classes don't replace a support contract. If the contract promises a response in 30 minutes, that promise wins. And an SLE is a forecast, so don't let it become a contract promise by accident. See [promises you can measure](#win-promises).

## Reserve places for support and for the project

If support can take every place, the project always loses. A stopped report is louder than a late portal. So split the 8 places before the week starts:

| Work | Places | Who decides what enters |
|---|---|---|
| Support | 3 | Suresh, with the class rules |
| Portal project | 4 | Divya, product owner on our side, with John |
| Improvement (intangible) | 1 | Arjun with the team |
| Expedite | +1 in an emergency | Suresh and Mohan together |

Two habits protect the split:

- **One support lead per week.** This person reads all new requests, answers simple ones, and sorts the rest. The other five don't open the support mailbox. The role changes every Monday.
- **A half-hour with the client each week.** John chooses the items for "Next". A new item can come in only if another goes out.

Say it word for word: *"We can start this today. Then the filter page waits. Which one do you want first?"* You don't say no. You show the price of yes.

When support needs more than its 3 places for three weeks in a row, that is a message. Look for the cause. For example, five faults from the same old file reader are one repair, not five tickets. Take this cause to the [status and change talks](#dl-governance).

## Use four measures every day

The Kanban Guide asks for four measures. Each one answers a different question, and only one of them can still save an item today.

| Measure | Question | How we use it |
|---|---|---|
| WIP | How much is open? | Compare with the limit each morning |
| Throughput | How much do we finish? | Count items per week for the forecast |
| Work item age | Which open item gets old? | Decide who to help today |
| Cycle time | How long did items take? | Build the SLE |

"Our average looks good," says Mohan in the first week.

Suresh points at one card. "This one is three weeks old. It doesn't know your average."

So **age is the best measure for the daily meeting**, because you can still change it. Read the board from right to left, so that the items closest to the finish come first. Ask three questions:

1. What is blocked, and who calls whom before noon?
2. Which item is older than 5 working days? What is the next small step?
3. Do we have a free place? Only now talk about new work.

Fifteen minutes are enough.

> **Limit:** never compare people by cycle time or by number of items. They will choose easy items and hide hard ones. For example, a new logo counts as much as a fault that appears only once a month. More on this in [measure performance without harm](#dl-measures).

Kanban or Scrum? You may mix them. [Which method fits?](#dl-method) helps you to choose.

## Sort a big pile before you work through it

You may take over hundreds of open items: tickets, mismatched records or old requests. Starting with the oldest one feels fair. It's usually the slowest way.

Think of a room full of washing. You don't wash one sock at a time. You make heaps first.

1. **Stop the inflow.** Find why new items arrive, and repair the biggest cause.
2. **Group by cause.** Read a sample, and give each item a short label.
3. **Look at size and risk.** Count the items, and also what each one is worth or can damage.
4. **Choose the order.** Large or risky items come first. One repair that closes a whole group comes early.
5. **Say what won't be done** by the deadline, early and with numbers.

With money, look at both directions separately. Too much of 500 and too little of 500 give a total of zero, but they're two problems.

Never delete an item to make the list shorter. Closing one without a fix needs approval from the person who owns the risk, with a written reason.

This table shows ticket groups, with numbers for illustration.

| Cause | Items | Action |
|---|---|---|
| Requests for a new test database | 160 | Build self-service with safe limits |
| Access requests | 90 | One standard role for each job |
| Everything else | 50 | Handle one by one |

**Self-service** means that the user does it alone, with the rules built in. This also answers "Can we hire more people?" First find out which work needn't exist. Then count the items that no longer arrive.

The common mistake is to celebrate items closed while the same cause creates new ones.

## A worked example

Six weeks later Mohan prepares the next call with John. All figures come from the board.

**Step 1: the flow before and after**

| | Before | After six weeks |
|---|---|---|
| Open items on average | 18 | 8 |
| Finished per week | 6 | 8 |
| Average time per item | 18 ÷ 6 = 3 weeks | 8 ÷ 8 = 1 week |

**Step 2: the service level expectation.** These are the cycle times of the last 20 finished items in working days, in order:

`1 1 2 2 2 3 3 3 4 4 4 5 5 5 6 6 7 9 12 16`

- The average is 100 ÷ 20 = 5 working days.
- 17 of the 20 items took 7 days or less. 17 ÷ 20 = 85%.
- So the SLE is: **"85% of standard items are finished in 7 working days or less."**

The SLE says openly that about one item in seven needs more time. An average would hide the one with 16 days.

**Step 3: the forecast for the portal.** There are 40 portal items left. In the last six weeks the team finished 3 to 5 of them per week.

| Case | Items per week | Weeks for 40 items |
|---|---|---|
| Good | 5 | 8 |
| Middle | 4 | 10 |
| Slow | 3 | 13.3, so 14 |

**Step 4: the mail to John**

> **Subject: Portal: 8 to 14 weeks, one decision needed**
>
> Hello John,
>
> we now finish about 8 items per week, and half of them are portal items. 40 portal items are left. At this speed we need 8 to 14 weeks, most likely about 10. New items in the list make it longer.
>
> - **Decision for Thursday:** the audit export has 9 items. If it moves to a second release, 31 items are left, and we need about 7 to 11 weeks.
> - **Support:** 85% of normal requests were finished in 7 working days or less.
>
> Regards, Mohan

John moves the audit export. "This is the first date from you that I believe," John says.

Two things still annoy Suresh. The oldest support item waits for the outside data platform. The team can't speed that up, and the item uses one of the three support places. And a new analyst writes "urgent" in every mail. Suresh answers each time with the same friendly question.

**Copy this team agreement:**

```text
FLOW AGREEMENT          Team: ____________   Valid from: ________
Our clock starts when an item enters: ________ and stops at: ________
Limits: Doing __  Review __  Test __   (total __)
Places: Support __  Project __  Improvement __  Expedite: at most 1
Expedite means: a client process is stopped, or stops before tomorrow.
Who may declare it: ________ and ________. We write down why.
Support lead this week: ________   Changes every: ________
Blocked: write who we wait for and since when. Call after __ day(s).
Item older than __ days: the team talks about it first.
SLE: __% of standard items in __ working days or less.
Client choice of next items: every ________, 30 minutes, with ________
We check these numbers again on: ________
```

## What goes wrong

In the second week, Suresh counts 14 cards under the sign "limit 8". "Those six aren't really started," says Mohan. "They're only a little bit started." Most rows here begin with a sentence like that.

| Mistake | What you see | What to do |
|---|---|---|
| Two boards, one for support and one for the project | People are planned twice | One board, with places for each kind |
| The limit exists but nobody follows it | 14 items under a "limit 8" sign | Ask each morning what we finish first |
| Blocked items move to a parking column | The limit looks fine and items get old | Leave them in place, and let them count |
| A huge item sits for weeks | The age grows, and nobody can help | Cut it into [slices](#dl-backlog) |
| The improvement place is always empty | The same faults come back | Fill it before the week starts |

## Say it in an interview

**How do you run support and project work in one team?**

> "I put both on one board, because the people are the same. Then I limit the open items and reserve places for each kind of work. One person per week receives all support requests, so the others can concentrate. Only a stopped client process counts as an emergency, and we allow one at a time. With the client I choose the next items every week. If something new comes in, I ask what should wait. So support can't quietly eat the project."

Put your own example here: a team that had production support beside new development.

**What does a WIP limit bring?**

> "It shortens waiting. If a team has eighteen open items and finishes six a week, an item takes about three weeks on average. Most of that time nobody works on it. With fewer open items, people help each other to finish. Problems also show earlier, because a blocked item takes a place. I start with a little more than one item per person, and I check after some weeks. It isn't magic. I also watch that throughput doesn't fall."

Put your own example here: a time when you stopped new starts, and what was finished after that.

**How do you give a date without detailed estimates?**

> "I count how many items the team really finished per week, for the last six to ten weeks. Then I divide the open items by the slow, the middle and the good weeks. This gives a range, for example eight to fourteen weeks. I tell the client the range and what can change it. I repeat it every week, because the range gets smaller. It works only if the items have a similar size and the team stays the same."

Put your own example here: a forecast from real data that you had to explain to a client.

## Check your understanding

**1. Why does the average time say less than the SLE?**

<details><summary>Answer</summary>

Many items take longer than the average. The SLE gives a time together with a probability, such as 85% in 7 days, so the client knows how often it can take longer.

</details>

**2. The Review column is full and a developer is free. What now?**

<details><summary>Answer</summary>

The developer helps to finish: a review, a test, or a call about a blocked item. Starting new work would only make the queue longer.

</details>

**3. A client asks for a new column "urgently". Which question do you ask?**

<details><summary>Answer</summary>

"What happens on your side if we deliver this next Wednesday and not today?" The answer shows the class: expedite, fixed date or standard.

</details>

**4. Support takes 5 of 8 places for three weeks. What does it tell you?**

<details><summary>Answer</summary>

The split doesn't match reality. Look for the cause of the support work, then agree with the client: fix the cause, add support capacity, or accept a later project date.

</details>

## Self-check

- How many items are open in my team today, and how many did we finish last week?
- Which open item is the oldest, and who can help with it tomorrow?
- Could every person in my team say what "expedite" means?

## Sources

- [The Kanban Guide, May 2025](https://kanbanguides.org/english/): the three practices, the four measures and the service level expectation.
- [Official Kanban Guide Glossary, Kanban University](https://kanban.university/wp-content/uploads/2023/04/The-Official-Kanban-Guide_Glossary.pdf): the four common classes of service.
- [Classes of service, Scrum.org blog](https://www.scrum.org/resources/blog/classes-service-kanban-what-are-they): examples, and the advice to break a limit only as an exception.
- [Little's law, Wikipedia](https://en.wikipedia.org/wiki/Little%27s_law): the relation and its conditions.
