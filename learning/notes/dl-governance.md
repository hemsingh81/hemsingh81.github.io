---
title: Ch 12 · Status, risks, steering and change requests
track: Running the project
date: 2026-12-24
summary: How to give an honest status, keep a risk list that people use, lead a steering meeting that decides, escalate without drama and handle changes in writing. With templates to copy.
---

Friday, almost six o'clock. A weekly report is open on a screen, and the mouse points at the small field for the colour. It moves to amber. It stays there for a while. Then it goes back to green, and the laptop closes. After this page, you can set up reports, meetings and rules that make this moment easy. That is **governance**: who decides what, with which information, and when.

## Learning objectives

After reading this page, you'll be able to:

- Set up three levels of meetings, each with its own decisions
- Define red, amber and green so that the colours mean something
- Keep a RAID log that leads to action
- Escalate a problem with facts, options and a date
- Prepare a steering paper that gets a decision
- Write a change request with three real options

## In short

Governance answers three questions: **Where are we really? What could go wrong? Who decides now?** The team answers the first one with facts that can be checked, not with a feeling. A short list of risks answers the second, and each line has an owner and a date. For the third, small decisions stay in the team, and big ones go to a steering group that meets to decide, not to listen. Changes are welcome, but each one shows its price in time, money and quality before somebody says yes. If you do this well, nobody is surprised, and red becomes a normal word.

## The story

SteppeStar Energy builds a gas plant. NeemTree delivers the online certificates and the handover system. Five vendors, NeemTree among them, send their data through one shared integration. The first handover is in 9 weeks, and the construction plan fixes that date (numbers of the story).

It's month five. Mohan's weekly report has been green for 12 weeks.

Robert, head of completions, opens the monthly call with a question. "Your report says green. Yesterday, I met the people from vendor 3 at the site. They say that not one of their records has reached your system. Which of you is right?"

Mohan looks at the plan. "78% of all tasks are closed, Robert."

"I didn't ask about tasks."

There's a silence. Arjun knows the answer. By now, three of the five vendor connections should work. Only one does, our own. Everybody in the team knows it.

After the call, Mohan is upset. "I wrote it in the report! Page four, line nine: 'Integration in progress.'"

"Why not on page one?" asks Arjun.

Mohan thinks about it. "In week eight, I wanted to make it amber. Then I thought: next week it will be fixed, and I don't want to look weak. It was always next week."

Mohan isn't a liar. The report had no rule for the colours, no place for bad news and no question that needed an answer. So the bad news waited on page four, until the client found it at the site.

## Words you need

| Word | Simple meaning |
|---|---|
| Governance | Who decides what, how and when |
| Steering group | Senior people from both sides who decide on scope, money, time and big risks |
| RAG | Red, amber, green: colours for a status |
| Watermelon status | Green outside, red inside |
| RAID log | One list of risks, assumptions, issues and dependencies |
| Risk | Something bad that may happen |
| Issue | Something bad that has happened |
| Mitigation | What you do now so that a risk gets smaller |
| Escalation | Taking a problem to the person who can solve it |
| Baseline | The agreed plan that you compare with |
| Change request | A written request to change the agreed scope, time or cost |

## Key takeaways

- Write the **rule for each colour** before the project starts.
- Count **results that work**, not tasks that are closed.
- Every risk needs **one owner, one next step and one date**.
- A steering meeting without a **question to decide** is only a presentation.
- A change is fine when its **price is visible** and somebody says yes in writing.

## Set up three levels of decisions

"When would you have called me?" Robert asks a day later.

"When I was sure," says Mohan.

"That's too late. I don't need your courage, Mohan. I need a rule."

Most projects need only three meetings. Each one has its own kind of decision, and a problem goes up only if the lower level can't solve it.

```mermaid
flowchart TB
  T["Team, every day<br/>Solves problems inside the plan"]
  W["Weekly project meeting<br/>Mohan and the client's lead<br/>Moves work inside scope, date and budget"]
  S["Steering group, every month<br/>Sponsors from both sides<br/>Decides on scope, date, money and big risks"]
  E["Extra steering call<br/>Within two working days"]
  T -- "Can't solve it in two days" --> W
  W -- "Needs a change of scope, date or money" --> S
  W -- "Can't wait for the monthly meeting" --> E
  S -- "Decision, in writing" --> W
  E -- "Decision, in writing" --> W
  W --> T
```

- The rule on each arrow is the important part. It tells people **when** to go up, so it isn't a personal question. For example, vendor 3 sends nothing for two days. Then nobody has to be brave: the topic goes to the weekly meeting.
- Decisions come back down in writing, on the same day if possible.

Agree the limits in the first month. In this example, one small number saves many arguments: the 5 person-days.

| Decision | Team | Weekly meeting | Steering group |
|---|---|---|---|
| Order of work in the next two weeks | Decides | Is informed | – |
| Extra work up to 5 person-days | Proposes | Decides | Is informed |
| Extra work above 5 person-days | – | Proposes | Decides |
| Move of the handover date | – | Proposes | Decides |
| A risk that can stop the site | Reports at once | Proposes | Decides |

> **Limit:** a project with four people and one friendly client doesn't need a steering group. A 20-minute talk with the sponsor every two weeks and a written summary are enough. Add a level only when decisions get stuck.

## Give a status that people can trust

A review of the records of 56 software project managers found that status reports were biased 60% of the time. Too positive was more than twice as common as too negative. The authors name reasons such as fear of blame, powerful sponsors, and leaders who ignore bad news. So the honest colour isn't only a question of character. It's a question of rules and of how people react.

**1. Write the colour rules down.** Do it before the first report. This is an example.

| Colour | Rule | What the reader must do |
|---|---|---|
| Green | The next milestone is on track, and its hard parts already work | Nothing |
| Amber | The milestone is at risk, and we have a plan that we can carry out ourselves | Read the plan, maybe help |
| Red | The milestone won't be met without a decision or help from outside | Decide by the date in the report |

**2. Give each area its own colour.** Use scope, date, cost, quality, team and client. The total is not an average. A British government guide tells its project reviewers that the rating "is not a calculation". It's a judgement, and someone must be ready to explain it. For example, five green areas and one red date aren't "almost green". The handover still fails.

**3. Use facts that a visitor could check.** "One of five vendor connections passes the agreed tests" is such a fact. "Integration 60% done" isn't.

"But 78% of the tasks is a fact too," says Mohan.

"Can Robert see it at the site?" asks Arjun. "No? Then it's a fact about us, not about the plant."

**4. Put the worst news first,** in the first three lines.

Copy this form for the weekly report. It fits on one page.

```text
WEEKLY STATUS   Project:            Week:         Total colour:   (last week:   )
In one sentence:
Decision needed: what ___  from whom ___  by when ___

Area      Colour  Fact that you can check            Next step, owner, date
Scope
Date
Cost
Quality
Team
Client

Next milestone:        Works today:   of   parts
Top 3 risks:
Good news of the week (one line):
```

**Make red safe.** When someone reports red, the first reaction decides if you'll ever hear it again. Say this:

> "Thank you for telling me now. What do you need, and who can give it?"

> **Mini-challenge:** the team says: "We're 90% done", for the third week. What do you ask?

<details><summary>Answer</summary>

Ask for results, not a percentage: "Which parts can I use today? What exactly is missing in the others?" Then count only the parts that work. If three of ten work, the honest number is three of ten.

</details>

## Keep a risk list that leads to action

A **RAID log** holds four kinds of entries: risks, assumptions, issues and dependencies. Many projects have one with 80 lines that nobody reads. Make yours short and look at it every week.

A useful risk has a cause, an event and an effect. "Integration risk" helps nobody. This one does: "Vendor 3 has no test data (cause). The connection may fail at the first handover (event). Then certificates must be typed by hand (effect)."

| Type | Entry | Owner | Next step | Date |
|---|---|---|---|---|
| Risk | Vendor 3 has no test data, so its connection may fail at the handover | Arjun | Send a sample file, test it with them on a call | Tuesday |
| Assumption | The site has internet in the handover building | Robert | Test with two phones at the site | Friday |
| Issue | Vendor 5 uses an old format, and all its messages are refused | Vendor 5's lead | Deliver the new format | In 2 weeks |
| Dependency | Linda's team confirms who may sign certificates | Linda | Send the list of names | Thursday |

**To put risks in order,** ask two questions. How likely is it: low, medium or high? How much would it hurt: low, medium or high? For example, the site has internet on most days, but one day without it stops every signature. That one stays high on the list. Work on the top five. Close the others, or look at them once a month.

**A mitigation is an action, not a wish.** "Watch closely" changes nothing. "Test with a sample file by Tuesday" does.

> **Limit:** some teams multiply points, such as 4 × 3 = 12. The result looks exact, but the points are guesses. Use them to sort the list, and don't use them to calculate money or time.

## Run a pre-mortem before the trouble starts

A risk list only holds what people dare to say. A **pre-mortem** helps them to say more. The team imagines that the project has already failed, and writes down why. The method comes from the psychologist Gary Klein.

Think of a family that plans a wedding outdoors. "Imagine it went badly. Why?" Somebody says rain, and somebody says the cook didn't get the date.

It takes about 45 minutes:

1. Say it clearly: "It's the day after the handover. It failed badly."
2. Each person writes reasons alone, for five minutes. Nobody talks.
3. Go round the table. Each person reads one reason, until no new ones are left.
4. Group the reasons. Choose the five that are most likely or would hurt most.
5. Give each of the five an owner, a next step and a date in the RAID log.

For illustration, the SteppeStar team could run it nine weeks before the first handover. These lines show what may come out.

| "It failed because ..." | What we do now | Owner |
|---|---|---|
| Three vendor connections were never tested together | Set a joint test date for each vendor | Arjun |
| Nobody knew who may sign a certificate | Ask Linda's team for the names | Mohan |
| The handover building had no signal | Test with two phones on site | Robert |

Why does it work? "What could go wrong?" sounds like doubt in the plan. "It failed, tell me why" asks for a story, so the quiet person's worry becomes a useful answer. The leader speaks last, or people copy the leader.

Use it after the plan exists and before the big spend: at kickoff, before a go-live, or before a fixed date. You don't need it for a small change that you can undo in minutes.

The common mistake is to stop at the list. A wall of 40 notes feels like good work and changes nothing. No owner and no date means no action.

## Escalate early and calmly

Escalation isn't a complaint about a person. It means that the problem moves to somebody who has the power to solve it. It should follow the rule on the arrow in the first diagram, and nobody should hear about it by surprise.

Do it in this order:

1. Talk to the person first: "We're stuck on this. I'd like to bring it to the steering group. Can we write it together?"
2. Write five lines: **facts, effect, options, our advice, date needed**.
3. Send it to the one person who can decide. A long list of people in copy is pressure, not information.
4. After the decision, tell everybody who was involved.

An example with five lines:

> **Facts:** Vendor 5 sends an old format. We've refused all of its messages since 3 May.
>
> **Effect:** Without a fix by 1 June, its certificates can't be online at the first handover.
>
> **Options:** (A) Vendor 5 changes its format. (B) We build a converter, 9 person-days. (C) File upload by hand for the first handover.
>
> **Our advice:** A, with C as the way out if A isn't ready by 1 June.
>
> **Needed:** your decision by Friday, because the converter would have to start on Monday.

**Check the contract too.** Many contracts ask for a written notice of a delay within a fixed number of days. A talk or a weekly report may not count. Ask the person who looks after the contract on the same day. This is general knowledge, not legal advice.

More scripts for bad news are in [difficult conversations](#daily-difficult-conversations).

## Lead a steering meeting that decides

The steering group decides on scope, date, money and big risks. It shouldn't hear a story about tasks. "Integration topics" isn't a point for this meeting. "Do we move the handover, yes or no?" is one. Send the paper two working days before, and talk to the most important person before the meeting. Then nobody has to react in public to something new.

A good agenda for 45 minutes:

| Minutes | Topic | Result |
|---|---|---|
| 5 | Decisions from last time: done or not? | Open points named |
| 5 | Status on one page | Everybody knows the colour and the reason |
| 25 | One to three decisions, with options | Decided, with a name and a date |
| 5 | Top risks, only what is new | Owner confirmed |
| 5 | Read the decisions aloud | The same understanding for all |

Open the most important point like this:

> "We need one decision from you today. There are three options, we recommend the second, and I'll explain in two minutes why."

> **Mini-challenge:** the sponsor sends a deputy who says: "I'll take it back to the office." What do you do?

<details><summary>Answer</summary>

Ask kindly what the deputy may decide today, and decide that part. For the rest, agree a date and offer a ten-minute call with the sponsor. Before the next meeting, ask for a deputy with the right to decide, or move the date.

</details>

## Handle changes in writing and without a fight

"Can the list also show a photo of the valve?" asks Robert at the end of a call. "It's only a small thing."

Mohan nearly says yes. Then Mohan says: "I like it. Give me until tomorrow, and I'll tell you what it costs."

Change is normal, because people learn. The danger is the silent yes. For example, ten small favours of half a day are a full week of work. If nobody wrote them down, this is called **scope creep** (the scope grows without a decision). At the end, the client sees a late project, and the team sees work that nobody paid for.

The way for every change is the same. Look how late the word "start" comes:

```mermaid
sequenceDiagram
  participant R as Robert, client
  participant M as Mohan, project manager
  participant T as Team
  participant L as Linda, contracts
  R->>M: We'd like a change
  M->>R: I repeat it in my words. Is this right?
  M->>T: Effect on time, cost, quality and risk?
  T-->>M: Estimate and options
  M->>R: One page with options and our advice
  R->>L: Option chosen
  L-->>M: Yes in writing, new baseline
  M->>T: Now we start
```

- The team is asked before the client gets an answer, so the estimate is real.
- Work starts after the written yes. In an emergency, a short email from the person who may decide is enough, and the form follows.

What counts as a change depends on the contract. See [contract models and change](#win-contracts).

> **Limit:** don't write a form for a two-hour change. Agree a small budget for such things, for example 10 person-days for the whole project, and keep a simple list of what was used.

## A worked example

**The new steering paper.** Two days after the difficult call, Arjun and Mohan sent one page to SteppeStar. Mohan had to search for the red in the template. Nobody had ever used it.

> **Total: red** (last week: green. That was wrong, and we've changed our colour rules.)
>
> **In one sentence:** three of five vendor connections should work today, and one does. Without a decision, two vendors won't be online at the first handover in 9 weeks.
>
> **Decision needed today:** how do we start at the first handover?

| Option | What it means | Date | Effort | Risk |
|---|---|---|---|---|
| A · All five online | Extra people at two vendors, tests at weekends | Likely late | High | High: no time for full tests |
| B · Three online, two with file upload | Vendors 4 and 5 upload a checked file each day | Can be kept | 14 person-days for the upload page | Medium: more manual work for some weeks |
| C · Move the handover | Everything online first | Site plan must move | Low for us, very high for the site | Construction waits |

> **Our advice:** B. We also ask SteppeStar to confirm to all five vendors that Arjun, as integration owner, may set their test dates.

Robert read it twice. "This is the first report from you that I can use," Robert said. The group chose B, and Robert wrote to the vendors on the same day.

**The change request.** In the same month, Robert asked for all certificates in a second language. In the past, somebody would have said "sure". This time, Mohan sent three options. There are 12 forms, and 4 of them are needed for the first handover.

| Work | All 12 forms | Only the 4 forms |
|---|---|---|
| Change the forms (1.5 days each) | 18 | 6 |
| Check the translation (0.5 days each) | 6 | 2 |
| New layout for the printed page | 8 | 8 |
| Testing | 10 | 4 |
| Analysis and coordination | 4 | 2 |
| **Person-days** | **46** | **22** |

> **Option 1:** all 12 forms before the first handover. 46 person-days. We'd have to stop work on two vendor connections. We advise against it.
>
> **Option 2:** 4 forms before, 8 forms after. 22 person-days now and about 24 later. The first handover date stays, if we start by Monday.
>
> **Option 3:** all 12 forms after the first handover. 46 person-days, no effect on the date. The site uses a printed translation until then.

Linda signed option 2 after four days, and the baseline was updated.

**What changed:** the weekly report was red for three weeks, then amber. Nobody was punished for it, and vendor 3 went online in the second week.

**The project isn't safe yet.** The file upload for two vendors means extra manual work and new mistakes. Vendor 5 has already missed its first new date. But now the people who can help know it in the same week.

## What goes wrong

Seven mistakes. The first two come straight from Mohan's old report:

| Mistake | What you see | What to do |
|---|---|---|
| Colours without rules | Green for 12 weeks, then suddenly red | Agree the rules in the first month |
| Status shows effort, not results | "78% of tasks closed" | Count parts that work |
| The messenger is punished | Bad news comes late or never | Say thank you, and ask what is needed |
| A risk list without dates | The same 40 risks every month | Five top risks, each with a next step |
| Steering group as an audience | 60 slides, no decision | One page, one to three questions |
| Escalation behind someone's back | Trust breaks for months | Tell the person before you send it |
| The silent yes | "It's only a small thing" | Write it down, also when it's free |

## Say it in an interview

### "How do you report a project that is going badly?"

"Early, and with a way forward. My report starts with one sentence that says what is wrong and which milestone is at risk. Then I give facts that anyone could check, for example 'one of five connections works'. After that come two or three options with effort and risk, and my advice. I tell the sponsor before the big meeting, so that it's not a surprise in public. And I say what we did wrong. A red report with options builds more trust than a green one that turns red a week before the date."

*This example comes from the story. Replace it with a true one of your own.*

Put your own example here: a time when you gave bad news early, and what the client decided because of it.

### "How do you control scope creep?"

"I don't try to stop changes, because clients learn during a project. I make them visible. When a wish comes, I repeat it in my own words, and the team estimates the effect on time, cost and quality. Then I give the client options, for example now, later, or instead of something else. The client decides and confirms in writing. For very small things, we have a little budget and a list. After two months, both sides can see what changed and why, and nobody argues about memory."

Put your own example here: a wish that you turned into two or three options, with the one that was chosen.

### "What makes a steering committee useful?"

"Two things: the right people and a real question. The people in the room must be able to decide on scope, date and money. If they can't, we need somebody else. I send one page two days before and speak to the main sponsor first. In the meeting, the status takes five minutes, and most of the time is for one to three decisions with options. At the end I read the decisions aloud and send them the same day. If there's nothing to decide, I cancel the meeting and send the page."

Put your own example here: a decision that a steering group took because you brought clear options.

## Check your understanding

**1. What is a watermelon status, and which rule prevents it?**

<details><summary>Answer</summary>

Green outside and red inside. A written rule for each colour helps, together with facts that can be checked, such as parts that work.

</details>

**2. What three parts does a useful risk have?**

<details><summary>Answer</summary>

Cause, event and effect. In the log, it also needs an owner, a next step and a date.

</details>

**3. When does a problem go from the weekly meeting to the steering group?**

<details><summary>Answer</summary>

When it needs a change of scope, date or money, or is a risk that can stop the site. If it can't wait, there's an extra call within two working days.

</details>

**4. Why does option 2 cost 22 person-days and not a third of 46?**

<details><summary>Answer</summary>

Some work doesn't depend on the number of forms. The new page layout takes 8 person-days for 4 forms or for 12.

</details>

## Self-check

- Could a visitor check the facts in my last status report?
- Which risk on my list has no next step or no date?
- Which small change did we accept this month without writing it down?

## Sources

- [Keil and others: The Pitfalls of Project Status Reporting](https://sloanreview.mit.edu/article/the-pitfalls-of-project-status-reporting/), MIT Sloan Management Review, 2014.
- [Delivery Confidence: Guide for review teams](https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/638436/delivery_confidence_guide_for_review_teams.pdf), UK government.
- The colour rules, limits and templates are common working practice with example values. Change them for your project.
- [Gary Klein: Performing a Project Premortem](https://hbr.org/2007/09/performing-a-project-premortem), Harvard Business Review, 2007.
