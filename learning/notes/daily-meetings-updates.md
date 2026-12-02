---
title: Meetings, updates and emails
track: Daily
date: 2026-12-01
summary: How to run short, useful meetings, write status updates leaders read, and send clear emails, with templates you can copy.
---

## In short

Every meeting needs a **purpose, an agenda and an outcome**. Every update should start with **the overall status and what you need**. Every email should make the reader's job easy: **subject says it all, main point first, clear ask, short**.

## Key takeaways

- Every meeting needs a **purpose, agenda and outcome**.
- Status updates start with the **status and the ask**.
- Keep stand-ups to 15 minutes. Solve problems afterwards.
- Emails: subject says it all, main point first, one topic, clear ask.
- Never reply to an angry email straight away.

## Running a meeting

The whole life of a useful meeting, starting with whether to hold it at all:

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

### Before

- **Is a meeting needed?** If it's just information, send an update instead.
- **Purpose in one line:** "Decide between option A and B for the data store."
- **Agenda** with times, shared in advance.
- **Invite only the people needed** to decide or contribute.

### During

1. **Open (1 minute):** "The goal today is to decide X. We have 30 minutes."
2. **Keep time.** Park side topics: "Good point. Let's take that offline."
3. **Bring in quiet people:** "Divya, you know this area. What do you think?"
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

## Real-life scenarios

### Scenario 1: The design meeting that went in circles

**The setting:** An hour-long meeting about choosing a message queue. Eight people attend, the discussion wanders into logging, deployment and someone's holiday plans, and it ends with "Let's continue next week." No decision.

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
> (At 25 minutes) "I'm hearing Service Bus, because we need guaranteed ordering and the volumes are moderate. Any strong objections?" (Silence.) "Decision: Service Bus. Ravi, could you write the ADR by Wednesday?"

**After (sent within an hour):**
> **Decision:** Azure Service Bus for order events (needs ordering; moderate volume).
> **Action:** Ravi writes ADR-007 by Wednesday.
> **Parked:** logging approach, Thursday design session.

**Lesson:** **goal, pre-read, time-box, decide, write it down.**

### Scenario 2: The weekly status email nobody read

**Before:** a long email listing every task completed, in no particular order. The one important risk (database access still missing) is in paragraph six. Nobody sees it. Two weeks later it blocks the project, and the client says, "Why didn't you tell us?"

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

**The setting:** Every morning, two developers start debugging a problem live during the stand-up. Ten people wait.

**What to say (kindly, in the moment):**
> "This looks important. Ravi and Divya, can you take it right after the stand-up? Let's finish updates first so everyone can get back to work."

**And once, to the whole team:**
> "Let's keep stand-up to 15 minutes: done, doing, blocked. Anything that needs discussion, we'll pick up straight after, with only the people involved."

### Scenario 4: The angry email at 11 pm

**The setting:** A client sends an email late at night, copying your manager: "Your team broke the integration AGAIN. This is unacceptable."

**Don't:** reply immediately, defensively, or "reply all" with blame.

**Do:**
1. **Check the facts first** (was it really your change?).
2. **Reply briefly and calmly**, the same night if it's urgent:
   > "Hi Suresh, thank you for flagging this. We're looking into it now and will update you by 9 am with the cause and the fix."
3. **Next morning, a clear update:**
   > "**Cause:** an API version change on our side last night. **Fixed:** rolled back at 7:40 am; integration working. **Prevention:** we've added a contract test so API changes can't break the integration again. Sorry for the disruption."
4. If it turns out it **wasn't** your change, say so factually and offer help: "The logs show the failure started after a certificate expired on the partner's side. Happy to join a call with them to fix it."

### Scenario 5: Presenting to a CIO with 10 minutes

**The setting:** You have 10 slides about modernising a platform. The CIO's assistant warns you: "She has 10 minutes, and she'll probably be late."

**A strong structure (slide titles tell the story):**
1. **"Recommendation: modernise in three phases over nine months, starting with reporting."**
2. "Today: late reports cost the business about X hours a week" (use their numbers).
3. "Phase 1 fixes the biggest pain in eight weeks."
4. "Cost and risk are lower than a full rebuild."
5. **"Decision needed today: approve Phase 1."**

The other five slides go into the appendix. If she arrives with only 5 minutes, you show slides 1 and 5.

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
