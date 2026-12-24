---
title: Meetings, updates and emails
track: Daily
date: 2026-12-01
summary: How to run short, useful meetings, write status updates that leaders read and send clear emails, with templates that you can copy.
---

The call is over. "So we take option A," says Amit at the coffee machine. "A? I've just written B to the client," says Anjali. After this page, you can end a meeting with one answer for everybody, and write updates and emails that people read to the end.

## Learning objectives

After reading this page, you'll be able to:

- Run a meeting with a purpose, an agenda and an outcome
- Write a status update that starts with the status and the ask
- Keep a daily stand-up short
- Write emails and chat messages that are easy to act on

## In short

Every meeting needs a **purpose, an agenda (list of topics) and an outcome (result)**. Every update should start with **the overall status and what you need**. Every email should be easy to read: **a subject that says it all, main point first, clear ask, short**.

Wednesday, 16:55. Eight people leave a one-hour call. Ask each one what was decided. You get five different answers, and three people do not know. Nobody was lazy, not Amit and not Anjali. The meeting just never said why it was happening.

## Words you need

| Word | Simple meaning |
|---|---|
| Purpose | Why the meeting happens |
| Agenda | The list of topics, with times |
| Outcome | The result at the end |
| Ask | The action or decision you need from someone |
| RAG status | Red, Amber or Green: bad, warning or good |
| Stand-up | A short daily team meeting |
| Time-box | A fixed time limit |
| Sponsor | The senior person who pays for the project |
| Escalate | Take a problem to someone with more power |
| Pre-read | A document to read before the meeting |

## Key takeaways

- Every meeting needs a **purpose, agenda and outcome**.
- Status updates start with the **status and the ask**.
- Keep stand-ups to 15 minutes. Solve problems later.
- Emails: the subject says it all, main point first, one topic, clear ask.
- Never reply to an angry email immediately. Take a break first. If it's urgent, a short and calm answer is enough for tonight.

## Running a meeting

This is the full life of a useful meeting. It starts with the question: should we meet at all?

```mermaid
flowchart TB
  need{"Is a meeting needed?"}
  upd["Send a written update instead"]
  subgraph sBefore["Before"]
    prep["Purpose in one line<br/>Agenda with times, shared in advance<br/>Only the people needed"]
  end
  subgraph sDuring["During"]
    open["Open<br/>goal and time available"]
    run["Keep time<br/>bring in quiet people<br/>summarise decisions as you go"]
    close["Close<br/>decisions, owners, dates"]
  end
  subgraph sAfter["After"]
    notes["Notes sent the same day"]
  end
  park["Parked side topics<br/>taken offline"]
  need -->|"no, it is just information"| upd
  need -->|"yes"| prep
  prep --> open --> run --> close --> notes
  run -.->|"side topic comes up"| park
```

**In plain English:** a meeting costs a lot and has one job: to decide, solve or agree together. Use it only for that job. Leave with the result written down.

**The question in action:**

> Pooja: "Can all eight of us meet for 30 minutes? The test data is ready."
>
> You: "Great! Is there something to decide?"
>
> Pooja: "No, it's only news."
>
> You: "Then one line in the chat is enough. You've just saved us four hours."

**An everyday comparison:** a bus shows where it is going and has a timetable and a last stop. Passengers know this before they get on. It does not turn into side streets. But a bus runs even if nobody gets on. A meeting with no purpose should be cancelled.

### Before

- **Is a meeting needed?** If you only give information, send an update instead.
- **Purpose in one line:** "Decide between option A and B for the data store."
- **Agenda** with times, sent before the meeting. For example: "Costs, 10 minutes. Risks, 10 minutes. Decision, 10 minutes."
- **Invite only the people needed** to decide or to add something.

**Special cases:**

- **The decision-maker cannot come.** Do not hold a "decision" meeting without them. Make it a meeting to agree a recommendation. Then send it and ask for a yes by a date.
- **Hybrid meetings** (some in the room, some online). People in the room often take over. Ask online people first. Keep notes in a shared document that everyone can see.

### During

1. **Open (1 minute):** "The goal today is to decide X. We have 30 minutes."
2. **Keep time.** Put side topics aside: "Good point. Let's take that offline."
3. **Bring in quiet people:** "Anjali, you know this area. What do you think?"
4. **Summarise decisions as you go.**
5. **Close (2 minutes):** decisions, owners, dates.

### After

Send notes on the same day:

> **Subject:** Decisions: data store design, 2 Dec
> **Decided:** We'll use Azure SQL for transactional data and Snowflake for reporting.
> **Actions:**
> - Hem: update the architecture diagram, Wed
> - Amit: estimate the migration effort, Fri
> **Open question:** retention period, to be confirmed by the client by 6 Dec.

> **Limit:** purpose, agenda and outcome are for working meetings. One-to-ones, team social time and early idea sessions need free talk. If you force a decision there, you lose ideas or trust.

> **Mini-challenge:** you are 25 minutes into a 30-minute meeting, and no decision is near. What do you do?

<details><summary>Answer</summary>

Say what is stopping the decision ("we're missing the cost figures"). Give one person the task to get it by a date. Say how you will decide: a short second meeting or a written yes.

</details>

## Status updates leaders actually read

Use **RAG status** (Red / Amber / Green) and lead with what matters.

> **Project status: Amber**
> **Summary:** On track for the 15 Jan go-live, but one risk needs a decision this week.
> **Done this week:** Data pipeline live in test; 3 of 5 reports complete.
> **Next week:** Remaining 2 reports; performance testing.
> **Risks / help needed:** Production database access is still pending from the client's security team. Without it by 10 Dec, go-live moves by a week. **Ask:** please escalate with their IT lead.

Rules:
- **Status and the ask come first.**
- **Be honest early.** Amber is better than a surprise Red.
- **Same format every week**, so people know where to look.

**An everyday comparison:** a traffic light. Drivers do not read text at a junction. They see a colour and act. Your status colour should tell a leader if they need to act, before they read a word. But traffic lights change by a timer. Your status should change as soon as the facts change.

> **Limit:** RAG only works if the colours are honest. "Watermelon" reporting means green outside and red inside. It happens when people feel that Amber is admitting failure. If a project has been Amber for six weeks with the same risk, the real status is Red with no plan.

**Special cases:**

- **Red with no ask** only frightens people. With Red, always say what you need and from whom.
- **Two readers, two needs.** The sponsor reads the first two lines. The delivery team reads the rest. Write for both, in that order.

> **Mini-challenge:** last week was Green. This week a vendor (supplier) says an important API will be three weeks late, and this moves go-live. You plan to "see if we can absorb it" before you change the colour. Is that a good idea?

<details><summary>Answer</summary>

No. Report Amber now, with the effect and a plan: "Amber: vendor API three weeks late; we're testing a workaround and will confirm by Friday." A surprise Red later loses much more trust.

</details>

## Daily stand-up: keep it to 15 minutes

Each person answers:
1. What did I finish yesterday?
2. What will I do today?
3. What's blocking me?

Solve problems **after** the stand-up, only with the people involved.

Question 3 is the one that people forget to answer:

> Karan: "Yesterday I worked on the export. Today I'll work on the export."
>
> You: "Is anything blocking you?"
>
> Karan: "No… well, I've been waiting for a test account since Monday."
>
> Kavya: "I can create one. Come to me right after this."

> **Limit:** the three questions are a habit, not a rule. The 2020 Scrum Guide (the official Scrum rules) removed them. It keeps the 15-minute time limit and the focus on progress to the sprint goal.

**Special cases:**

- **Teams in different time zones.** Often it is better to write the stand-up in a chat channel. Add a short live call twice a week. Then nobody has to join a call at midnight.
- **The stand-up becomes a report to the manager.** People talk to the boss, not to each other. The manager should speak last, or not at all. For example, stand a step behind the circle. Then people look at each other, not at you.

## Writing clear emails

### The checklist

- **Subject line** says the topic and the action: "Decision needed by Thu: release date".
- **First line** has the main point or the request.
- **Short paragraphs**, bullet points for lists.
- **One email, one topic.** For example, ask about the release date and the team lunch in one email. You'll get an answer about lunch.
- **Clear ask** with a date.
- **Read it once as the receiver** before sending.

### Before and after

**Before:**
> Hi team, hope you're well. Following up on our discussion last week regarding the performance issues we've been observing in the reporting module, I've done some analysis and it seems like there might be several factors contributing including indexing, query design and possibly data volume…

**After:**
> **Subject:** Report page slowness: fix planned tonight, no action needed
>
> Hi team,
> The report page slowdown is caused by a missing database index. I'll add it tonight at 8 pm IST; the page will be unavailable for about 10 minutes.
> Expected result: load time back under 2 seconds.
> I'll confirm tomorrow morning.

> **Limit:** "main point first" suits most work email, but not all. Some cultures and senior readers expect a greeting before business. Also, bad news about a person (not a project) needs some background first.

## Chat messages (Teams / Slack)

- **Don't send just "Hi".** Put the full question in the first message.
- Use **threads** to keep topics together.
- For anything **sensitive or emotional**, call instead.

**Before and after:**

> Before: "Hi Amit" … (four minutes later) … "you there?"
>
> After: "Hi Amit, does the orders API return 409 or 422 for a duplicate order? I'm writing the client error handling. No rush, any time today."

## Presenting to leaders or clients

- **Start with the conclusion**, then the supporting points.
- **One message per slide**, written as the slide title: "Option B costs less and ships two weeks earlier."
- **Prepare for three likely questions.** For example: "What does it cost? Who does the work? What happens if we wait?"
- **Finish with the decision or next step you need.**

> **Limit:** starting with the conclusion can fail with a doubtful or surprised audience. If your advice goes against what they believe, first give one line of background ("costs doubled since March"). Then give the conclusion. SCQA in [Speaking clearly](#daily-speaking-clearly/h-rule-4-scqa-for-explaining-a-problem-or-proposal) is made for this.

## Real-life scenarios

### Scenario 1: The design meeting that went in circles

**The situation:** a one-hour meeting to choose a message queue. Eight people attend. The talk moves to logging, deployment and someone's holiday plans. It ends with "Let's continue next week." There is no decision.

**How to run it better:**

**Before (the invite):**
> **Subject:** Decide: message queue for order events (30 min)
> **Goal:** choose between Azure Service Bus and Event Hubs.
> **Pre-read:** one-page comparison (attached): cost, ordering, throughput, team skills.
> **Attendees:** the people who'll build and run it (5 people).

**During:**
> "Our goal is a decision in 30 minutes. Everyone's read the comparison. Let's take 5 minutes for questions, 15 for discussion, and decide in the last 10."
>
> (When logging comes up) "Good point. I'll park logging for Thursday's session."
>
> (At 25 minutes) "I'm hearing Service Bus, because we need guaranteed ordering and the volumes are moderate. Any strong objections?" (Silence.) "Decision: Service Bus. Amit, could you write the ADR by Wednesday?"

**After (sent within an hour):**
> **Decision:** Azure Service Bus for order events (needs ordering; moderate volume).
> **Action:** Amit writes ADR-007 by Wednesday.
> **Parked:** logging approach, Thursday design session.

**Lesson:** **goal, pre-read, time-box, decide, write it down.**

### Scenario 2: The weekly status email nobody read

**Before:** a long email that lists every finished task, in no order. The one important risk (database access is still missing) is in paragraph six. Nobody sees it. Two weeks later it stops the project, and the client says, "Why didn't you tell us?"

**After:**
> **Subject:** Weekly status (Amber): action needed on database access
>
> **Status: Amber.** On track for 15 Jan, **if** we get production database access by 10 Dec.
>
> **Action needed (client IT):** approve the access request raised on 25 Nov.
>
> **Done:** pipeline live in test; 3 of 5 reports complete.
> **Next:** remaining 2 reports; performance tests.

**Lesson:** **the most important thing goes in the subject line and the first sentence.**

### Scenario 3: The stand-up that takes 40 minutes

**The situation:** every morning, two developers start to fix a problem live during the stand-up. Ten people wait.

**What to say (kindly, in the moment):**
> "This looks important. Amit and Anjali, can you take it right after the stand-up? Let's finish updates first so everyone can get back to work."

**And once, to the whole team:**
> "Let's keep stand-up to 15 minutes: done, doing, blocked. Anything that needs discussion, we'll pick up straight after, with only the people involved."

### Scenario 4: The angry email at 11 pm

**The situation:** a client sends an email late at night and copies your manager: "Your team broke the integration AGAIN. This is unacceptable."

**Don't:** reply immediately or to defend yourself, or "reply all" with blame.

**Do:**
1. **Check the facts first** (was it really your change?).
2. **Reply briefly and calmly**, the same night if it's urgent:
   > "Hi David, thank you for flagging this. We're looking into it now and will update you by 9 am with the cause and the fix."
3. **Next morning, a clear update:**
   > "**Cause:** an API version change on our side last night. **Fixed:** rolled back at 7:40 am; integration working. **Prevention:** we've added a contract test so API changes can't break the integration again. Sorry for the disruption."
4. If it turns out it **wasn't** your change, say so factually and offer help: "The logs show the failure started after a certificate expired on the partner's side. Happy to join a call with them to fix it."

### Scenario 5: Presenting to a CIO with 10 minutes

**The situation:** you have 10 slides about modernising a platform. The CIO's assistant warns you: "She has 10 minutes, and she'll probably be late."

**A strong structure (the slide titles tell the story):**
1. **"Recommendation: modernise in three phases over nine months, starting with reporting."**
2. "Today: late reports cost the business about X hours a week" (use their numbers).
3. "Phase 1 fixes the biggest pain in eight weeks."
4. "Cost and risk are lower than a full rebuild."
5. **"Decision needed today: approve Phase 1."**

The other five slides go into the appendix (extra pages at the end). If she has only 5 minutes, you show slides 1 and 5.

## Check your understanding

1. What three things should every meeting have?

<details><summary>Answer</summary>

A purpose, an agenda and an outcome, and notes sent the same day.

</details>

2. Your project has sat at Amber for six weeks with the same risk. What's the honest status?

<details><summary>Answer</summary>

Probably Red, with a plan and an ask. A very long Amber is often a watermelon.

</details>

3. Does the Scrum Guide require the three stand-up questions?

<details><summary>Answer</summary>

No. Since 2020 it keeps the 15-minute time limit and the focus on the sprint goal. The team chooses the format.

</details>

## Related case studies

- [Real-world case studies](#daily-case-studies-real-world), case 2 (GitLab): updates on a schedule during a crisis.
- [Architect case studies](#daily-case-studies-architect), case 1: changing a status from green to amber, with a plan.

## Self-check

- Did my last meeting end with written decisions, owners and dates?
- Is the most important risk in the **subject line** or first sentence of my status report?
- How long did today's stand-up take?
- Did I send any email this week that could have been half as long?

## Sources

- Barbara Minto, *The Pyramid Principle*: conclusion first, then grouped supporting points.
- Scrum Guide (Ken Schwaber and Jeff Sutherland): the Daily Scrum is time-boxed to 15 minutes.
- RAG (Red/Amber/Green) status reporting: a standard project-management practice.
