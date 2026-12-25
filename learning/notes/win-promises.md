---
title: Ch 9 · Promises you can measure: SLA, SLO, KPI
track: Winning the work
date: 2026-12-24
summary: What SLI, SLO, SLA, OLA and KPI mean, how to calculate an availability that you can keep, and how to write service promises and service credits without traps.
---

"The portal is always available." A nice sentence, until somebody asks two questions. Also during the update on Sunday night? Also when another company's system is down? "Always" can allow more than three hours of downtime a month, or only four minutes. The price is very different. After this page, you can say which one you mean. And you can promise a number that you can keep.

This is general knowledge, not legal advice. For a real contract, ask your legal team.

## Learning objectives

After reading this page, you'll be able to:

- Tell SLI, SLO, SLA, OLA and KPI apart
- Translate a percentage into minutes per month
- Calculate the availability of a chain of systems
- Define response and repair times with a clear clock
- Write a speed target that you can test
- Agree service credits and exclusions that are fair to both sides

## In short

An **SLI** is a measurement. An **SLO** is your target for it. An **SLA** is a promise in a contract, with a consequence when you miss it. Keep your own target stricter than the promise, so that you can react before it costs money.

Before you sign a percentage, do three things. Translate it into **minutes**. Multiply **all systems** that must work together. And ask **who gets up at night** to keep it. Then write down what is measured, where, over which time, and what doesn't count. Few good promises are better than many. If the client can't feel a number, it probably doesn't belong in the contract.

## The story

It is a video call between Jaipur and the city. James from procurement shares a page of the draft contract for running the service. It comes from an older contract for the city's phones.

"Three lines," says James. "The portal is available 99.9% of the time. All faults are solved within four hours. For each miss, you give back 5% of the monthly fee. That's standard, isn't it?"

Sandeep is about to say yes. Suresh, who leads operations, is faster. "May I ask one thing? 99.9% of *which* time?"

"Of all time, I think," says James.

"Then we may be down for 43 minutes a month. If something breaks at three in the morning, ten minutes are gone before the right person sits at a computer."

Jennifer, the city's IT director, smiles a little. Then Arjun asks: "Who pays when the payment provider is down? Or your billing system?"

"That's not our problem," says James. "You sell us the portal."

"The billing system is ours," says Jennifer quietly. "It was down for five hours last month."

Now nobody speaks. James looks at the page again. "So what do these three lines really mean?"

"For now, they mean a fight in the first bad month," says Prakash from legal. "Give us two days. We'll bring lines that you can check yourself."

(Numbers of the story.)

## Words you need

| Word | Simple meaning |
|---|---|
| SLI | Service level indicator: what you measure |
| SLO | Service level objective: your target for the measurement |
| SLA | Service level agreement: a promise in a contract, with a consequence |
| OLA | Operational level agreement: a promise between teams inside one company |
| KPI | Key performance indicator: any number that shows if a goal is reached |
| XLA | Experience level agreement: a promise about what users feel |
| Availability | The part of the time in which the service works |
| Service credit | Money back when a promise is missed |
| Percentile | "95% are faster than this" |
| Response time | Time until somebody starts to work on a fault |
| Restore time | Time until the service works again |

## Key takeaways

- No consequence means it's an SLO. A consequence makes it an SLA.
- Translate each percentage into **minutes per month** before you agree.
- Systems in a row **multiply**. The chain is weaker than its weakest part.
- "Four hours" means nothing without a **clock** and a definition of "solved".
- Promise only what you can **measure and influence**.

## Five short words and how they fit together

Look for two numbers in this Lakeview example, 99.7% and 99.5%. Somebody left a gap between them on purpose.

```mermaid
flowchart TB
  A["SLI, the measurement<br/>share of minutes in which sign-in works"] --> B["SLO, our own target<br/>99.7% each month"]
  B --> C["SLA, the promise in the contract<br/>99.5%, or money back"]
  D["OLA, promise inside NeemTree<br/>operations calls a developer in 30 minutes"] --> B
  C --> E["KPI of the city<br/>share of payments made online"]
```

- The SLO (99.7%) is stricter than the SLA (99.5%). The space between them is your warning time.
- The OLA makes sure that your own teams can keep the promise.
- The KPI belongs to the client. It shows if the portal is useful, not only if it's running. For example, a portal that runs all month and that nobody uses to pay has a perfect SLI and a sad KPI.

James finds the gap at once. "Your own target is higher than the one that you give me. What are you hiding?"

"My alarm clock," says Suresh. "At 99.7 I get nervous. At 99.5 you get money. I want to wake up before you do."

There is a simple test from Google's book on reliability. Ask: *what happens if we miss it?* If nothing is agreed, it's an SLO. More on targets inside a team is in [the chapter on SLOs](#sre-slos).

> **Limit:** a small internal tool doesn't need all five. One target and one person who looks at it each week are enough.

## Availability: from percent to minutes

Percentages look alike. Minutes don't. Read the last column too, because it tells you who must be awake for each step. The month has 30 days.

| Availability | Down per month | What it needs |
|---|---|---|
| 99% | 7.2 hours | Repair in office hours is often enough |
| 99.5% | 3.6 hours | Somebody reacts in the evening and at the weekend |
| 99.9% | 43 minutes | People on call day and night, automatic alarms |
| 99.95% | 22 minutes | Copies that take over without a person |
| 99.99% | 4.3 minutes | Everything recovers by itself, also after a bad release |

"From 99.9 to 99.99, that's only one more nine," says Sandeep.

"It's 4.3 minutes," says Suresh. "At night I need longer than that to find my glasses."

### Systems in a row multiply

A customer of Lakeview wants to pay a bill. Four systems must work at the same time:

| System | Availability | Who is responsible |
|---|---|---|
| Portal, our code and releases | 99.8% | NeemTree |
| Cloud platform and database | 99.95% | NeemTree, with the cloud provider |
| Sign-in service | 99.9% | Outside provider |
| Payment provider | 99.9% | Outside provider, chosen by the city |

Now multiply:

1. Our part: 99.8% × 99.95% = **99.75%**. That is 108 minutes a month.
2. With sign-in and payment: 99.75% × 99.9% × 99.9% = **99.55%**. That is 194 minutes, more than 3 hours.
3. If each payment also had to ask the old billing system live, and that system had 99%, the result would be about **98.6%**. That is more than 10 hours.

"But every part has at least 99.8," says Sandeep. "How can the whole have less?"

"Because they don't fail on the same night," says Suresh. "Each one brings its own bad minutes, and the customer gets them all."

This is one reason why the portal shows the balance of last night and doesn't ask the billing system live. The design makes a better promise possible. This decision is explained in [the architect's part of a proposal](#win-architect).

So 99.9% for "paying a bill" can't be kept, however good the team is. Say it like this:

> "We can promise 99.5% for the parts that we run. For the payment provider we show you the numbers each month, but we can't guarantee them. Together we get about 99.5% for a full payment, if everybody keeps their numbers."

> **Limit:** the calculation expects that faults are independent and that each number is true. Both are only roughly right. A cloud SLA covers defined parts only, and it pays you a credit. It doesn't make your portal work. After three months, use your own measurements.

## Response, repair and the clock

"Solved within four hours" has three open questions. Which faults? Which hours? And what is "solved"? First, sort faults by their effect. For example, a spelling mistake on the help page is level 4, even if the mayor finds it. The levels are an example, not a standard:

| Level | Effect | Somebody starts | Works again | Clock |
|---|---|---|---|---|
| 1 | Nobody can use the portal, or data is in danger | 15 minutes | 4 hours | Day and night |
| 2 | An important function fails, no other way | 30 minutes | 8 hours | Office hours |
| 3 | A function fails, but there is another way | 4 hours | 3 working days | Office hours |
| 4 | Small fault or question | Next working day | In a planned release | Office hours |

- "Works again" can be a temporary way. The real repair comes later. Write this down. For example, the team takes back the last release at night and finds the error the next day.
- The clock stops while you wait for an answer of the client. Write this down too.

**The clock changes everything.** A level 2 fault arrives on Friday at 16:30. Office hours are 9:00 to 17:00 in the city, Monday to Friday. The target is 8 hours.

- With an office clock: 30 minutes on Friday, 7.5 hours on Monday. The limit is **Monday, 16:30**.
- With a day and night clock, the limit is **Saturday, 00:30**.

It is the same "8 hours" in the contract. But the second one needs people at night. A week has 168 hours, and one person works about 40. So one chair, day and night, needs 4.2 people. With holidays and illness it is about **5 people**. An on-call plan for level 1 only is much cheaper. So ask what the client really needs at night.

**Time zones help only partly.** Night in a US city is daytime in Jaipur, so people there can restart a service or take back a release. But Lakeview's customer data stays in the country. For faults with real data, somebody in the country must be on call. And the city's office hours are night work in Jaipur. Put both into the price.

Here is one night of Suresh, with a level 1 fault. Watch the two times: when somebody answers, and when the portal works.

```mermaid
sequenceDiagram
  participant M as Monitoring
  participant S as Suresh, on call
  participant D as Developer
  participant J as Jennifer
  M->>S: 02:10 sign-in fails
  Note over M,S: The clock starts at 02:10
  S->>J: 02:20 we are working on it
  Note over S,J: Response after 10 minutes, target 15
  S->>D: 02:25 please help, as agreed inside our company
  D->>S: 03:05 last release is taken back
  S->>J: 03:15 the portal works again
  Note over S,J: Restored after 65 minutes, target 4 hours
```

> **Mini-challenge:** Harbor & Pine needs its report by 6:00 every working day. Somebody writes "99% on time each month". A month has 21 working days. What does it mean?

<details><summary>Answer</summary>

One late report in 21 days is already only 95.2%. So 99% means "never late". For rare events, count them instead: "at most one late report in three months, and we call before 5:30 if we see a problem."

</details>

## Speed that you can test

"The portal must be fast" can't be tested. A good speed target has five parts: which action, how fast, for how many of the requests, under which load, and where it's measured.

**Where does the load come from?** Calculate it with the client's own numbers. Lakeview has 90,000 households and sends bills in three groups.

1. One group is 30,000 bills on one evening.
2. Assume that 40% open the portal that evening: 12,000 visits.
3. Assume that half of them come in the two busiest hours: 6,000 visits, so 3,000 per hour.
4. A visit takes 6 minutes: 3,000 × 6 ÷ 60 = **300 people at the same time**.
5. With space for surprises, test with **500**.

The target is now:

> "95% of page views are ready in under 2 seconds, with 500 users at the same time and two years of bills. Measured at the server for one hour, before each large release."

**Why "95%" and not the average?** Look at 100 page views. 90 take 0.6 seconds, 4 take 1.2 seconds and 6 take 9 seconds. The average is 1.1 seconds and looks fine. But 6 of 100 people wait for 9 seconds. The 95% target shows the problem, because only 94 are under 2 seconds.

> **Mini-challenge:** the client also wants "under 2 seconds on every phone, everywhere". What do you answer?

<details><summary>Answer</summary>

You can't control every phone and every mobile network. Offer a server target that you promise, and a second number from real phones that you only report. If the reported number is bad, look at it together.

</details>

## Choose numbers that don't lie

"In my first job, we had a target for closed tickets," says Suresh. "We were the best team of the year. Some tickets we closed four times."

Every number changes how people behave. So check each KPI with these questions.

| Question | Bad example | Better |
|---|---|---|
| Can we influence it? | Number of customer calls | Calls about portal faults |
| Is it easy to cheat? | Closed tickets per week | Solved tickets, and how many come back |
| Does the user feel it? | Server load | Share of payments that work at the first try |
| Does it have a partner? | Speed alone | Speed together with quality |
| Can both sides check it? | A number from our own spreadsheet | One monitoring page that both can open |

**Keep the list short.** The UK Sourcing Playbook warns that more than 10 to 15 KPIs for one service make a contract too complicated. For Lakeview, five are enough.

**Green outside, red inside.** Sometimes all promises are kept, and the users are still unhappy. People call this the **watermelon** effect. For example, each ticket is answered in time, but the answer is "please call another number". One way out is an XLA, a target for what users feel. A simple start is one question after each solved ticket: "Did this help you?" Which numbers to use for a team is in [measure performance without harm](#dl-measures).

## Time the whole way, as the user sees it

Your server answers quickly, and users still say the service is slow. Both can be true. The server time is only one part of the wait.

Think of a pizza order. The oven takes ten minutes, but you wait from the phone call to the doorbell.

Write down every step from the real event to the user's screen. Then record a time at each step, for the same item.

```mermaid
flowchart LR
  E["Event happens"] --> I["Somebody or something enters it"]
  I --> S["Server saves it"]
  S --> C["Cache or queue"]
  C --> P["Phone asks for news"]
  P --> V["Screen shows it"]
```

Look for waits that no server graph shows: a person typing, a cache that holds old data, or an app that asks only every few seconds. If it asks every 10 seconds, the average extra wait is about 5 seconds. Repair the largest part first, not the easiest one.

The same idea protects each release. An app can pass in your test lab and start slowly on older phones. So measure on real devices too, and by group: phone type, app version and network. Release to a small share of users first. Compare with the old version, and stop if the number gets worse.

State the promise with two ends: "A saved order appears on the screen within 5 seconds for 95 of 100 orders." This number is for illustration.

The common mistake is to defend your own graph. Say instead: "We measure different things. Let's time the whole way together."

## Check a number that somebody else reports

A partner does part of your service and reports 99% success. Your users complain. Before you accuse anybody, find out what the number counts.

Think of a child who says "I tidied my room". You may not mean the same thing by "tidy".

Ask these questions:

1. What does "done" mean in their system? It may mean "we tried once".
2. When does the clock start and stop?
3. Which cases are left out, for example bad addresses or holidays?
4. Who sets the status, and does that person gain from closing it?
5. Is the average hiding one area or one group of customers?

Then take a few real cases and follow each one from start to end. Compare the partner's record with what the customer saw.

Translate each partner status into your own words in one table. If a status is unknown, keep it unknown. Don't guess that it means success.

| Partner status | Your meaning |
|---|---|
| "Closed" | Unknown until there is proof |
| "Handed over" with a signature or code | Delivered |
| "Attempted" | Not delivered |

Agree the proof in the contract, and check a sample yourself. Short questions to customers also help. Split the result by area, because a good total can hide a bad place.

The table and the 99% are for illustration.

The common mistake is to copy the partner's number into your own report, as if you'd measured it.

## A worked example

Two days later, NeemTree sends this page to James and Jennifer. Copy the form for your own service.

```text
SERVICE PROMISES     Lakeview portal       Period: calendar month

1 Availability  99.5% of all minutes. "Available" means: a test user can
                sign in and open a bill. Checked every minute from outside.
2 Speed         95% of page views under 2 seconds at the server,
                up to 500 users at the same time.
3 Faults        Level 1: start 15 minutes, works again 4 hours, day and night.
                Levels 2 to 4: as in the table, Monday to Friday, 9:00 to 17:00, city time.
4 Recovery      After a serious failure: back in 4 hours,
                at most 1 hour of data lost. Tested twice a year.
5 Report        By working day 5: all numbers, all faults, next actions.

Doesn't count   Planned work, told 5 days before, at night, up to 2 hours.
                Faults of the payment provider, the sign-in provider
                and the city's own systems. We still report them.

Money back      From 99.0% to below 99.5%:  5% of the monthly fee
                Below 99.0%:               10% of the monthly fee
                Never more than 10% in one month.
Start           After three months of measuring together.
Review          Every 6 months: is each number still useful?
```

Check the lines against each other. One level 1 fault of 4 hours is 240 minutes, but 99.5% allows only 216. So the 4 hours are the outer limit, and the team must usually be much faster.

James reads it twice. "This is less than 99.9%."

"Yes," says Arjun. "It's the number that we can keep. For 99.9% we need a second copy of everything and five more people. We can price it. But your customers pay their bills in the evening, not at three in the morning."

Jennifer decides: "Take the 99.5. I'd rather have a true number."

**The first real month.** The three months of measuring are over, and now the promises count. In this month, the portal can't be used for 250 minutes in total. This is how the page helps:

| Reason | Minutes | Does it count? |
|---|---|---|
| Planned work, two nights | 60 | No, announced |
| Payment provider down | 70 | No, but it is in the report |
| Our own release with a fault | 120 | **Yes** |
| **Sum** | **250** | **120** |

- Counted: 120 of 43,200 minutes. The availability is **99.72%**. The SLA of 99.5% is kept.
- It's only just above our own target of 99.7%, which allows about 130 minutes. So Suresh stops new releases until the cause is clear.
- Without the list of exclusions, it would be 99.42%, and NeemTree would pay back 5%.

**The minutes that nobody counts.** For a customer who wanted to pay, all 250 minutes were bad. A kept SLA doesn't help this person. So Jennifer now shows the 70 minutes to the payment provider, and the portal gets a clear message: "Payment isn't possible at the moment. Your due date moves by one day."

## What goes wrong

| Mistake | What you see | What to do |
|---|---|---|
| A percentage is copied from an old contract | Nobody knows what is measured | Minutes, chain, clock: then the number |
| Outside systems are in the promise | You pay for the faults of others | List what doesn't count, but report it |
| "Solved" isn't defined | A fight about each ticket | "Works again", also in a temporary way |
| SLO and SLA are the same number | The first warning is already a penalty | Your own target is stricter |
| Averages for speed | Green report, angry users | Percentiles, with a load |
| Penalties without a limit | One bad month takes the margin of the whole year | A cap per month, checked by legal |
| Too many KPIs | A long report that nobody reads | Five numbers with an owner |
| Promise starts on day 1 | Money back in the first weeks | Measure together for three months first |

## Say it in an interview

**1. "What is the difference between an SLA and an SLO?"**

> "The SLO is our own target, and the SLA is a promise in the contract. The easy test is the question: what happens if we miss it? If the client gets money back, it's an SLA. I always set the SLO stricter. For example, we promise 99.5%, and our own target is 99.7%. So we see a problem before it costs money. And both need a measurement that the two sides can check, or we'll discuss the number and not the problem."

Put your own example here: a service where your own target warned you early, with the two numbers.

**2. "The client asks for 99.99%. What do you say?"**

> "First I translate it: that's about four minutes a month. A person can't even react in that time, so everything must recover by itself. Then I ask what a stop really costs, and at which hours. I also multiply the systems in the chain, because a payment provider with 99.9% already breaks the promise. Then I show two or three levels with their price. Most clients choose a lower number for the whole system, and a higher one for the one function that they really need."

Put your own example here: a target that you changed after a talk about real cost or real hours.

**3. "All SLAs are green, but the client is unhappy. What now?"**

> "Then we measure the wrong thing, or not everything. I talk with the users and look at their last bad days. Often the time is lost between two systems, or tickets are closed but not solved. I'd add one number that users feel, for example payments that work at the first try. And I'd remove one that nobody uses. I also look at faults outside our contract. We don't pay for them, but we can help to make them visible and shorter."

Put your own example here: a time when the report was good and the users were not, and what you changed.

## Check your understanding

**1. What does 99.9% mean in a month of 30 days?**

<details><summary>Answer</summary>

About 43 minutes of downtime. A single fault at night can use all of it.

</details>

**2. Two systems in a row have 99.5% each. What is the result?**

<details><summary>Answer</summary>

0.995 × 0.995 = about 99.0%. That is roughly 7 hours a month, twice as much as for one system.

</details>

**3. A fault with 8 hours arrives on Friday at 16:30. When is the limit?**

<details><summary>Answer</summary>

It depends on the clock. With office hours from 9:00 to 17:00 it is Monday, 16:30. With a day and night clock it is Saturday, 00:30.

</details>

**4. Why does Lakeview's contract start the penalties only after three months?**

<details><summary>Answer</summary>

Before that, nobody knows the real numbers. Both sides measure together, correct the measurement and then agree on a fair start.

</details>

## Self-check

- Can I say in minutes what my current contract promises each month?
- Which outside system could break my promise, and is it on the list of things that don't count?
- Which number in my monthly report did nobody ask about in the last half year?

Next: how to explain all this in front of the client is in [present, prove and negotiate](#win-orals).

## Sources

- Google, *Site Reliability Engineering*, [chapter 4, Service Level Objectives](https://sre.google/sre-book/service-level-objectives/): SLI, SLO, SLA, percentiles, and the stricter own target
- Microsoft, Azure Well-Architected, [reliability targets](https://learn.microsoft.com/en-us/azure/well-architected/reliability/metrics): downtime table, multiplied targets, and what a cloud SLA doesn't cover
- TechTarget, [What is an operational-level agreement?](https://www.techtarget.com/whatis/definition/operational-level-agreement-OLA)
- HappySignals, [guide to experience level agreements](https://www.happysignals.com/the-practical-guide-to-experience-level-agreements-xlas): XLA and the watermelon effect
- Cabinet Office, UK, [The Sourcing Playbook](https://www.gov.uk/government/publications/the-sourcing-and-consultancy-playbooks/the-sourcing-playbook-html): the number of KPIs
- The levels, times and credits are examples of the story. The calculations were made with a script.
