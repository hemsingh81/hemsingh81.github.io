---
title: Ch 10 · Quality gates, acceptance, release and the first weeks live
track: Running the project
date: 2026-12-24
summary: How to decide that software is ready, go live without a bad surprise and look after it in the first weeks. With quality gates, user acceptance, a go/no-go sheet, a tested way back and clear rules for the end of extra support.
---

Take ten seconds and name the person who says "go" or "stop" for your next release. One name. If your answer was "the team", or "well, usually...", you're not alone. After this page, you can decide with proof that software is ready, take it live, and hand it to the people who run it.

## Learning objectives

After reading this page, you'll be able to:

- Set quality gates that ask for evidence, not for opinions
- Prepare a user acceptance test that gives a clear answer
- Choose a release method that fits the risk
- Lead a go/no-go meeting and write down the decision
- Test the way back before you need it
- Plan the first weeks live and end them with agreed rules

## In short

A release is a **decision about risk**, made with evidence. You collect the evidence in small steps, called quality gates. Business users then try their real work and say if they accept it. Before go-live, one person decides "go" or "no-go", with criteria that were agreed weeks earlier. The team has already practised the way back to the old system. After go-live, the project team gives extra support for a short time. That time ends when agreed conditions are true, not when people are tired.

## The story

Harbor & Pine manages money for investors on the US west coast. Every morning, 14 reports must be ready by 6:00 Pacific time. NeemTree has built a new reporting service. Go-live is on Monday. Today is Thursday (numbers of the story).

Mohan shows the test result on the screen: 96% of the tests pass. "We are green," says Mohan. John, head of investment operations, smiles. John has already told the senior managers about Monday.

Then Swati, who leads testing, asks a small question. "If the new reports fail on Monday, how long does it take to go back to the old way?"

Nobody answers. Amit thinks about it. "We start the old spreadsheets by hand. Maybe an hour?"

"Maybe?" asks John.

"We have never tried it," says Amit.

On Friday they try it. It takes one person 3 hours and 40 minutes. Before, several people shared this work, but they have other tasks now. Arjun writes two times on a page. To be ready at 6:00, one person must start at 2:20. But the data from the outside platform arrives only at 2:30. So even an immediate start is too late, and most faults are seen much later.

"So at 5:00 in the morning," John says slowly, "there is no way back at all."

"Yes," says Arjun. "The reports are good. Our plan for a bad morning isn't."

John is not happy. The senior managers expect Monday. What should the team do now, and what should it have done a month ago?

## Words you need

| Word | Simple meaning |
|---|---|
| Quality gate | A point where work stops until agreed evidence is there |
| UAT | User acceptance test: business users try their real work and accept it or not |
| Exit criteria | Conditions that must be true before a phase ends |
| Go/no-go | The meeting where one person decides to release or to wait |
| Rollback | Going back to the last version or process that worked |
| Parallel run | Old and new work side by side, and you compare the results |
| Canary release | A few users get the new version first, then everybody |
| Feature switch | A setting that turns a function on or off without a new release |
| Hypercare | Extra support straight after go-live |
| Runbook | Step-by-step instructions for running a system |
| Severity | How much damage a fault does |

## Key takeaways

- A gate needs **a question, evidence and an owner**. Without evidence it is only a meeting.
- UAT is the test of the **real work**, not the first full test of the software.
- Agree the go/no-go criteria **weeks before** the meeting, when nobody is under pressure.
- A way back that nobody has practised is **a hope, not a plan**.
- Hypercare ends when the **agreed conditions** are true.

## Build quality gates that ask for evidence

Five gates stand between a finished change and a stable service. Look at the way back: who fails at gate 4 starts again at gate 3.

```mermaid
flowchart TB
  A["Gate 1 · Merge<br/>Reviewed, automatic tests pass"]
  B["Gate 2 · Ready for full test<br/>Runs in a test environment like production"]
  C["Gate 3 · Ready for users<br/>No serious fault open, test data ready"]
  D["Gate 4 · Go-live<br/>Accepted, way back practised, support ready"]
  E["Gate 5 · End of hypercare<br/>Stable, operations can run it alone"]
  F["Fix, then come back"]
  A --> B --> C --> D --> E
  C -- "Evidence missing" --> F
  D -- "Evidence missing" --> F
  F --> C
```

- A tool can check most of gates 1 and 2.
- Gates 3, 4 and 5 involve the client, so their criteria need the client's agreement.

For each gate, write a question, the evidence and a name. The name is the part that people forget.

| Gate | Question | Evidence | Who decides |
|---|---|---|---|
| 1 · Merge | Is this change safe to add? | Review done, tests pass | The reviewer |
| 2 · Full test | Can we test it as a whole? | It runs with all connections | Test lead |
| 3 · Users | Can users do real work with it? | No critical or high fault open, security check done | Product owner on our side |
| 4 · Go-live | Is the risk acceptable? | UAT signed, rollback time measured | Client's owner |
| 5 · End of hypercare | Can operations run it alone? | Agreed days without a serious incident | Client's owner and operations |

**A percentage is weak evidence.** "96% of tests pass" says nothing about the 4% that fail.

"So what are they?" asks John.

"Spelling mistakes," says Swati. "Or the main total on page one. The number looks the same."

Ask for the list of failures, with the damage that each one can do.

> **Limit:** more gates don't always mean more safety. DORA, a research programme on software delivery, found no evidence that formal approval from outside the team lowers the share of failed changes. It advises peer review and automatic checks instead. So let tools check the routine parts, and keep people for the real risk decisions.

How to do the review at gate 1 is in [the code review cycle](#dl-code-review).

## Prepare acceptance so that the answer is clear

UAT often goes wrong in the same way. The users get a login and the sentence "please test". They send 60 comments, and nobody knows if the answer is yes. Prepare it in this order:

1. **Choose real work, not screens.** "Produce the morning risk report for a day when one price is missing" is a good test. "Check the report page" isn't.
2. **Agree the exit criteria** in writing before the first test.
3. **Bring real-like data.** Ask the client which days were difficult in the last year, for example the end of a quarter. Remove or replace private data first, by the client's rules.
4. **Name the testers and free their time.** Users have a normal job too. Two people for two hours a day is better than ten people "when they can".
5. **Meet for 20 minutes every day.** Sort each comment into one of three groups: fault, change or question.
6. **Get a clear answer from one owner:** accepted, accepted with a list, or not accepted.

The word in the middle decides who pays and who waits. So agree on it on the day when the comment comes.

| Comment from a user | Group | What happens |
|---|---|---|
| "The total is wrong when a price is missing." | Fault | Fix before go-live, test again |
| "I'd like a filter by region." | Change | Goes to the backlog or a change request |
| "Why is the date in this format?" | Question | Answer today, update the user guide |

A sentence that you can say word for word when a new wish comes in:

> "That's a good idea, and I've written it down. It wasn't in the agreed scope, so it won't stop the release. Shall we look at it together next week?"

> **Mini-challenge:** on the last day of UAT, the client's owner says: "Looks fine to me." Is it accepted?

<details><summary>Answer</summary>

Not yet. "Looks fine" has no scope and no date. Thank the owner and send three lines the same day: what was tested, which small faults stay open, and "please reply 'accepted' if this is correct".

</details>

## Choose how to go live

"On Monday we switch," says John. "What else can we do?"

"There are four other ways," says Arjun. "None of them is free. Read the last column first."

| Way | How it works | Good when | Price that you pay |
|---|---|---|---|
| All at once | Everybody moves on one day | The parts can't be separated | The whole risk is on one day |
| Pilot group | One team or site first | Sites work alone | Old and new must both be supported |
| Parallel run | Both run, you compare | Results are numbers that must agree | Double work for a while |
| Canary release | A few users first, then more | Many users, good monitoring | Two versions at the same time |
| Feature switch | Live but switched off | You release often | Old switches must be cleaned up |

"Can we start with three reports?" asks Mohan.

"My team needs all 14," says John. "Three don't help anybody at 6:00."

So a pilot is out. A parallel run fits better, because each report can be compared number by number.

> **Limit:** a pilot is only useful if you accept a bad result. The Canadian government cancelled the pilot of its Phoenix pay system in June 2015, because of major defects. It kept its plan and went live in 2016 without one. A parliamentary report says that 30 of 111 checked functions were missing at the start. About 20% of the others had failed a test and weren't tested again. The decision to go live wasn't documented.

**Which approval does a change need?** ITIL, a widely used guide for running IT services, sorts changes into three types. A *standard* change is low-risk, repeated and approved in advance. A *normal* change gets a risk check and an approval. An *emergency* change takes a fast path and is usually reviewed afterwards. For example, a new user is standard, a new report is normal, and a repair at 3:00 at night is an emergency. Ask early which type your releases will be. The waiting time belongs in the plan.

## Decide go or no-go with one owner

The meeting should take 30 minutes and hold no surprises.

1. **Three to four weeks before:** agree the criteria and the name of the person who decides.
2. **Two weeks before:** practise the release and the way back, with a clock.
3. **One day before the meeting:** send the sheet with the evidence.
4. **In the meeting:** go through each line, hear each owner, decide, write it down.

**The way back needs four answers.** How long does it take? Who can start it? Until what time is it still possible? What happens to data that was entered in the new system? The third answer is called the *point of no return*. Write it as a clock time. "Early in the morning" isn't one.

Copy this sheet and fill it in for your next release.

```text
GO/NO-GO SHEET
Release:                      Planned date and time (both time zones):
Person who decides:           Deputy:

Criterion (agreed on <date>)            Evidence (link)     Owner     Yes / No
1. UAT accepted by the owner
2. No critical or high fault open
3. Release practised, time measured
4. Way back practised, time measured
5. Monitoring and alerts tested
6. Support plan with names and hours
7. Users and helpdesk informed

Open risks that we accept, and who accepts them:
Way back: how long ___   last possible start ___   who starts it ___
Decision: GO / NO-GO / GO WITH CONDITIONS      Conditions:
Decided by:                    Date:
```

A calm way to say no-go to a client:

> "My recommendation is to wait one week. The product is good, but we can't go back in time if something fails. I'd like to fix that first. The new date is Monday the 14th, and here is what will be true by then."

> **Mini-challenge:** six of seven lines are "yes". Line 5, alerts, is "no". The sponsor says: "Six out of seven is a pass." What do you do?

<details><summary>Answer</summary>

Don't count lines. Ask what the missing one means: "Without alerts, the users find the fault before we do." Then offer a real choice: wait two days, or go live with a named person who checks every hour for the first week. The sponsor may choose the second option, and it's written on the sheet as an accepted risk.

</details>

## Look after the first weeks

**Hypercare** is a time of extra support after go-live. The people who built the system answer directly, and fixes are quick. There's no fixed length. One vendor guide suggests two to eight weeks as a first estimate.

Agree three things before go-live:

- **Who is there, and when.** Write names and hours in both time zones, for example "Amit, 2:00 to 6:30 Pacific, that's 15:30 to 20:00 in India in winter".
- **How a fault is reported.** One channel, with a severity and a time for the first answer.
- **The exit criteria,** such as "10 good mornings in a row, no critical fault open, and operations has solved two incidents alone".

Here's a morning in hypercare at Harbor & Pine, in Pacific time. Find the minute after which nobody discusses any more.

```mermaid
sequenceDiagram
  participant P as Outside platform
  participant S as New reporting service
  participant T as NeemTree support
  participant J as John's team
  P->>S: 2:30 data arrives
  S->>T: 4:20 reports built, checks passed
  T->>J: 5:15 morning message, all 14 reports ready
  alt A check fails before 5:15
    T->>J: 5:15 we use the old reports today
    T->>S: Find the cause, no pressure from the clock
  end
  J->>J: 6:00 markets team starts work
```

- The support team sends a message every morning, also when all is well. Otherwise, John can't know if silence means "fine" or "still asleep".
- 5:15 is the decision time. If a check has failed by then, they switch and don't discuss.

**The end of hypercare is a handover.** Operations needs the runbook, the access rights, the alerts and the list of known faults. The best test is a week where operations leads and the project team only watches. More on running a service with clear targets is in [SLOs and error budgets](#sre-slos).

> **Limit:** hypercare can become a habit. For example, Amit's phone still rings for every alert in month four. Then the service isn't stable, or the work was never really handed over.

## Fault, change or question?

In the first weeks, every message from the client looks like a bug. Many aren't. If you fix them all as bugs, the team works for free and the real faults wait.

Sort each report into one of three kinds. A **fault** means that the system doesn't do what was agreed. A **change** means that it does what was agreed, and somebody now wants something else. A **question** means that nobody needs new code, only an answer or some training.

Think of a new kitchen. A door that doesn't close is a fault, and a wish for one more drawer is a change.

Do this for every report:

1. Write what happened and what the person expected.
2. Find the agreed line: a story, an acceptance criterion or a signed list.
3. Choose fault, change or question. Say which line you used.
4. Give a fault a severity. Give a change to the Product Owner or the change process.
5. If you can't agree, fix an urgent harm first. Decide later who pays.

The table shows three reports, made up for illustration, from the reporting service at Harbor & Pine.

| Report | Agreed line | Kind | Next step |
|---|---|---|---|
| "One fund is missing from report 3" | All active funds appear | Fault, high | Fix before the next morning |
| "We also want last year's numbers" | Current year only | Change | John decides with the change process |
| "Where do I find yesterday's file?" | The runbook names the folder | Question | Show the folder, and improve the guide |

Agree these three words **before** go-live, with the severity levels and who decides a dispute. The contract may also name a warranty period. Ask your contract team what it covers, and don't guess.

Sometimes there's no agreed line. Then don't call it the client's mistake. Say that it was never written, and decide together.

The common mistake is to argue about the word while the harm continues. The other one is to say yes to each small change, to be kind. After four weeks, hypercare has become a second project that nobody planned.

## Check before you say the problem is over

The error graph is low again, and people want to leave the call. Low errors show that new requests mostly work. They don't show that the harm is repaired.

Think of a kitchen after a small fire. The flames are out, but you still check the walls, the food and the alarm.

Go through these points before you close:

- **Stable.** Watch for an agreed time, under normal load. Know which number would open the problem again.
- **Half-done work.** Search for orders, payments or files that started and didn't finish. For example, a customer paid, but no order exists.
- **Waiting work.** Look at queues and automatic retries. They may still fail, or may run a step twice.
- **People.** Tell support and the client what happened, who was affected and what to do now.
- **Watch.** Name one person for the next hours, and how to reach them.
- **Notes.** Save times, messages and actions while people remember them.

Say it in clear words: "The service works again since 20:45. We're still checking 30 unfinished orders. Kiran watches until midnight." The numbers and names are for illustration.

A temporary fix needs an owner and a date too. A switched-off feature or a changed setting is easy to forget.

The common mistake is to treat "the graph is green" as "the customer is fine". How a team runs the whole event is in [incident command](#sre-incident-command).

## A worked example

**The decision on Friday.** Arjun wrote one page for John with two options. Option A was Monday, with no way back in time. Option B was one week later, with two people who make the old reports in parallel every morning. They'd be finished before 5:00. Then going back would mean only sending the other set of files. The team measured that: 15 minutes. John chose option B, and Arjun helped with the message to the senior managers.

> **Subject: New reports start one week later, on Monday the 14th**
>
> The new reports are correct in all tests. On Friday we practised going back to the old process. It took one person 3 hours and 40 minutes. That is too slow for our 6:00 deadline.
>
> We use one more week to run old and new side by side. After that, we can switch back in 15 minutes.
>
> Cost: about 2 hours of extra work each morning for two people, until the parallel run ends. No action is needed from you. John

**The go/no-go sheet one week later** looked like this.

| Criterion | Evidence | Owner | Result |
|---|---|---|---|
| UAT accepted | John's email: 14 of 14 reports accepted | John | Yes |
| No critical or high fault open | 3 low faults, all in text labels | Swati | Yes |
| Release practised | Twice, 25 minutes each | Amit | Yes |
| Way back practised | Twice, 15 minutes. Decision time: 5:15 | Amit | Yes |
| Alerts tested | A test alert reached two phones | Amit | Yes |
| Support plan | Names and hours for 10 mornings | Mohan | Yes |
| Users informed | Message sent, 20-minute demo held | John | Yes |

Decision: **go**, by John. Accepted risk: three wrong labels, to be fixed in week one.

**The first weeks.** Mornings 1 to 3 were so quiet that Mohan checked twice if the message had really gone out. On morning 4, one price file from the outside platform was incomplete, and the new service stopped. At 5:15 the old reports were ready to send. But the support person waited for the new ones, because "it's almost done". They came at 6:12. So the rule was there, but it wasn't followed.

The team did two things. The switch at 5:15 no longer needs anybody's permission. And an alert now starts when a file is incomplete or 15 minutes late. The exit rule was 10 good mornings in a row, so the count started again on morning 5. Hypercare ended after morning 14, four days later than planned.

**What John still worries about:** the data of the outside platform can be late again. If it's very late, the old reports are late too, and NeemTree can't fix that. John now talks to the platform vendor about a promised delivery time. How to agree such promises is in [promises you can measure](#win-promises).

## What goes wrong

Some sentences in the middle column sound harmless. Listen for them in your next meeting:

| Mistake | What you see | What to do |
|---|---|---|
| Testing is cut to save the date | "We'll test the rest in production" | Show the untested parts by name, and let the owner accept that risk in writing |
| Nobody owns the decision | "The team decided" | Write one name on the sheet, and a deputy |
| The way back is only on paper | "It should take an hour" | Practise it with a clock |
| Release before a holiday or month end | Few people are there when it breaks | Choose a quiet day with the full team next morning |
| Hypercare without an end | The project team never leaves | Agree exit criteria before go-live |

## Say it in an interview

### "How do you decide that a system is ready to go live?"

"I agree the criteria with the client three or four weeks earlier, when everybody is calm. I want evidence for each one: users accepted the real work, no serious fault is open, alerts work, and we've practised the way back with a clock. One person on the client's side decides, and we write the decision down. If one line is a no, I don't hide it in a percentage. I explain the risk in business words and offer two options. Then waiting a week becomes a choice, not a failure."

Put your own example here: a release where you showed evidence that changed the date or the plan.

### "Tell me about a go-live that had problems."

"I tell it in four steps. First, what users noticed, for example late reports on day four. Second, what we did in the first hour, and who we informed. Third, the real cause. Often it's a rule that nobody followed. Fourth, what we changed, so that it doesn't depend on one brave person. I don't blame another vendor, because our plan must work on their bad days too."

*This example comes from the story. Replace it with a true one of your own.*

Put your own example here: a real go-live fault that you helped to solve, with the change that you made afterwards.

### "The client insists on the date, but you think it's too early. What do you do?"

"First I ask what the date protects. Sometimes it's a contract or a law, sometimes only a promise in a meeting. Then I make the risk concrete: what can fail, who feels it, and how long recovery takes. I bring options: a smaller release on the date, a parallel run, or a short delay. The client decides, because it's their business risk. My job is to make sure that they see it clearly and that it's written down. Only for a legal or safety problem would I refuse and escalate."

Put your own example here: a fixed date where you made the first release smaller instead of cutting the tests.

## Check your understanding

**1. What three parts does a quality gate need?**

<details><summary>Answer</summary>

A question, evidence and a person who decides.

</details>

**2. Why is "96% of tests pass" weak evidence?**

<details><summary>Answer</summary>

It hides what the other 4% are. You need the list of failures and the damage each one can do.

</details>

**3. The way back takes 3 hours 40 minutes and the deadline is 6:00. When is the last possible start?**

<details><summary>Answer</summary>

2:20. After that time you can't be ready by 6:00 with the old way.

</details>

**4. When does hypercare end?**

<details><summary>Answer</summary>

When the agreed exit criteria are true, such as 10 good mornings in a row and a support team that can solve incidents alone.

</details>

## Self-check

- For my next release: how long does the way back take, and when did we last practise it?
- Who decides go or no-go, and does this person know it?
- Which written condition ends our extra support?

## Sources

- [DORA: Streamlining change approval](https://dora.dev/capabilities/streamlining-change-approval/): on outside approval, peer review and automatic checks.
- [Public Accounts Committee of Canada, Report 53 on the Phoenix pay system](https://www.noscommunes.ca/documentviewer/en/42-1/PACP/report-53/page-18), 2018.
- [ITSM.tools: Change enablement in ITIL 4](https://itsm.tools/change-enablement/): standard, normal and emergency changes.
- [Martin Fowler: Canary Release](https://martinfowler.com/bliki/CanaryRelease.html).
- [LeverX: SAP hypercare](https://leverx.com/blog/sap-hypercare): a vendor guide, used for the length of hypercare.
- The gates, the sheet and the UAT steps are common working practice, not research.
