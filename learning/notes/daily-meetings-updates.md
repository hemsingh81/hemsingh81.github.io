---
title: Meetings, updates and emails
track: Daily
date: 2026-12-01
summary: How to run short, useful meetings, write status updates leaders read, and send clear emails, with templates you can copy.
---

## In short

Every meeting needs a **purpose, an agenda and an outcome**. Every update should start with **the overall status and what you need**. Every email should make the reader's job easy: **subject says it all, main point first, clear ask, short**.

## Running a meeting

### Before

- **Is a meeting needed?** If it's just information, send an update instead.
- **Purpose in one line:** "Decide between option A and B for the data store."
- **Agenda** with times, shared in advance.
- **Invite only the people needed** to decide or contribute.

### During

1. **Open (1 minute):** "The goal today is to decide X. We have 30 minutes."
2. **Keep time.** Park side topics: "Good point. Let's take that offline."
3. **Bring in quiet people:** "Priya, you know this area. What do you think?"
4. **Summarise decisions as you go.**
5. **Close (2 minutes):** decisions, owners, dates.

### After

Send notes within the same day:

> **Subject:** Decisions: data store design, 2 Dec
> **Decided:** We'll use Azure SQL for transactional data and Snowflake for reporting.
> **Actions:**
> - Hem: update the architecture diagram, Wed
> - Ravi: estimate the migration effort, Fri
> **Open question:** retention period, to be confirmed by the client by 6 Dec.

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

## Daily stand-up: keep it to 15 minutes

Each person answers:
1. What did I finish yesterday?
2. What will I do today?
3. What's blocking me?

Problem-solving happens **after** the stand-up, with only the people involved.

## Writing clear emails

### The checklist

- **Subject line** says the topic and the action: "Decision needed by Thu: release date".
- **First line** has the main point or the request.
- **Short paragraphs**, bullet points for lists.
- **One email, one topic.**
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

## Chat messages (Teams / Slack)

- **Don't send just "Hi".** Put the full question in the first message.
- Use **threads** to keep topics together.
- For anything **sensitive or emotional**, call instead.

## Presenting to leaders or clients

- **Start with the conclusion**, then the supporting points.
- **One message per slide**, written as the slide title: "Option B costs less and ships two weeks earlier."
- **Prepare for three likely questions.**
- **Finish with the decision or next step you need.**

## Sources

- Barbara Minto, *The Pyramid Principle*: conclusion first, then grouped supporting points.
- Scrum Guide (Ken Schwaber and Jeff Sutherland): the Daily Scrum is time-boxed to 15 minutes.
- RAG (Red/Amber/Green) status reporting: a standard project-management practice.
