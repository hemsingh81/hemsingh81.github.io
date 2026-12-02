---
title: Speaking clearly · articulation with examples
track: Daily
date: 2026-12-01
summary: Simple structures to make every answer, update and explanation clear, with before-and-after examples you can copy.
---

## In short

Clear speakers do three things: **they say the main point first, they give a few reasons in a clear order, and they stop**. This page gives you five structures that make that easy, and shows each one with a real-life before-and-after example.

## Key takeaways

- **Lead with the answer** (BLUF), then the reasons.
- Pick a structure for the moment: PREP for opinions, STAR for stories, SCQA for proposals.
- Explain technical things with **everyday comparisons**.
- Pause instead of using filler words.
- Before speaking, decide the **one thing** they must remember.

## Rule 1: Lead with the answer (BLUF)

**BLUF** means "Bottom Line Up Front". It comes from military writing: put the conclusion first, then the details.

| Before (unclear) | After (BLUF) |
|---|---|
| "So we looked at the pipeline yesterday and there were some issues with the Aladdin feed, and Airflow retried, and then the Snowflake load was a bit late, but…" | "**Today's reports are on time.** Yesterday one data feed was late; it retried automatically and caught up. No action is needed from you." |

**When to use:** status updates, emails, answering a manager or client.

## Rule 2: PREP, for giving an opinion

**PREP = Point, Reason, Example, Point.**

> **Point:** "I recommend we add an evaluation step before each AI release."
> **Reason:** "Without it, quality can drop and nobody notices until users complain."
> **Example:** "At TCW we tested every release against a fixed set of questions, which caught problems before users saw them."
> **Point:** "So let's add the same gate here."

**When to use:** meetings, design discussions, interviews ("What do you think about…?").

## Rule 3: STAR, for telling a story about your work

**STAR = Situation, Task, Action, Result.** It's the standard way to answer "Tell me about a time when…" in interviews.

> **Situation:** "At TengizChevroil, completion paperwork like certificates and change notices was handled by hand."
> **Task:** "I was responsible for designing a better solution."
> **Action:** "I designed four Azure applications for those workflows, and added validated data flows into Power BI dashboards."
> **Result:** "Manual effort dropped by 60% and processing errors by 25%."

Tip: spend most of your time on **Action**, your own decisions, and always finish with a **Result**.

## Rule 4: SCQA, for explaining a problem or proposal

**SCQA = Situation, Complication, Question, Answer.** It comes from Barbara Minto's *The Pyramid Principle*, used widely in consulting.

> **Situation:** "Our support team answers many questions every week."
> **Complication:** "Many are repeats, and the answers are buried in old emails and runbooks."
> **Question:** "How can we answer repeats faster without losing accuracy?"
> **Answer:** "An AI assistant that searches those documents and answers with sources."

**When to use:** proposals, presentations, explaining why a change is needed.

## Rule 5: What → So what → Now what

A quick way to share any update or finding.

> **What:** "Query time on the report page went from 2 seconds to 9 seconds this week."
> **So what:** "Users will notice, and the morning deadline is at risk."
> **Now what:** "I'll add an index tonight and confirm the fix tomorrow morning."

## Explaining technical things to non-technical people

1. **Start with the business outcome**, not the technology.
2. **Use an everyday comparison.** For example: "RAG is like an open-book exam: the AI looks up the answer in our own documents before replying."
3. **Avoid jargon**, or explain it in one short sentence.
4. **Check understanding**: "Does that make sense for your team?" (not "Do you understand?").

| Too technical | Clear |
|---|---|
| "We'll implement a vector store with embeddings and a LangGraph retrieval chain." | "We'll make our past answers searchable by meaning, so the assistant finds the right one even if the words are different." |
| "The ETL has idempotent retries with reconciliation." | "If a data load fails, it safely tries again, and we double-check the totals match." |

## Speaking habits that improve clarity

- **Pause instead of filler words.** Silence sounds confident; "basically… actually… so…" does not.
- **One idea per sentence.** Short sentences are easier to follow.
- **Signpost:** "There are three reasons. First… Second… Finally…"
- **Slow down on key numbers and names.**
- **Finish strongly**: end with the point or the next step, not "…so yeah."

## Before you speak: the 10-second check

Ask yourself: **"What is the one thing I want them to remember?"** Say that first.

Then pick the structure that fits the moment:

```mermaid
flowchart TB
  one["10-second check<br/>What is the one thing they must remember?"]
  q{"What are you<br/>about to say?"}
  bluf["BLUF<br/>Answer first, then the details"]
  prep["PREP<br/>Point, reason, example, point"]
  star["STAR<br/>Situation, task, action, result"]
  scqa["SCQA<br/>Situation, complication, question, answer"]
  wsn["What, so what, now what"]
  one --> q
  q -->|"status update or a direct question"| bluf
  q -->|"an opinion"| prep
  q -->|"a story about your work"| star
  q -->|"a problem or a proposal"| scqa
  q -->|"a finding or quick update"| wsn
```

## Practice exercise

- Rewrite your last three status messages using BLUF.
- Answer "What's your biggest achievement?" using STAR, aloud, in under 90 seconds.
- Explain RAG to a friend who is not technical, using one everyday comparison.

## Real-life scenarios

### Scenario 1: The director stops you mid-sentence

**The setting:** A delivery director joins your project call for five minutes between other meetings. She asks, "Where are we on the migration?"

**A weak answer:**
> "So, last week we started analysing the source tables, and we found that some of them have, like, inconsistent date formats, so Ravi wrote a script, but then the client's DBA said…"

She interrupts: "Sorry, are we on track or not?"

**A strong answer (BLUF):**
> "We're one week behind, and we have a plan to recover. The source data has more quality issues than expected. We've automated the clean-up, so the remaining tables will move faster. I'll confirm the new date by Thursday. Nothing needed from you yet."

**Why it works:** the first sentence answers her question. The second explains it. The last tells her whether she needs to act. She can leave in 30 seconds, fully informed.

### Scenario 2: "Why should we use Snowflake?" from a finance manager

**The setting:** A client finance manager, not technical, asks why the design includes Snowflake as well as SQL Server.

**A weak answer:**
> "Snowflake is a cloud-native columnar MPP data warehouse that separates storage and compute, so we get elastic scaling…"

He nods politely and understands nothing.

**A strong answer (everyday comparison):**
> "Think of SQL Server as the shop counter: it handles each sale quickly as it happens. Snowflake is the back office where we total everything up for reports. Separating them means heavy month-end reports never slow down the day-to-day work. And with Snowflake we pay mainly for the reporting power we actually use."

**Why it works:** a familiar picture, the business benefit, and a cost point a finance manager cares about.

### Scenario 3: A STAR answer that rambles, and the fixed version

**The question:** "Tell me about a time you improved a process."

**Weak (no structure):**
> "At TengizChevroil there was a lot of manual stuff, certificates and so on, and we built some apps on Azure, and Functions, and Power BI, and it was quite complex because there were many contractors, and eventually it was much better."

The interviewer doesn't know what *you* did or what "much better" means.

**Strong (STAR):**
> **Situation:** "At TengizChevroil, completion paperwork like commissioning certificates and change notices was handled by hand."
> **Task:** "As solution architect, I had to design a digital replacement."
> **Action:** "I split it into four focused applications on ASP.NET Core and Azure Functions, defined how they exchange data with the construction systems, and added checked data flows into Power BI so leadership could see progress at each stage."
> **Result:** "Manual effort dropped 60%, errors 25%, and we released updates twice as fast."

**Why it works:** the listener can follow each step, and the numbers make it memorable.

### Scenario 4: Proposing an idea in a team meeting (PREP)

**The setting:** The team is debating whether to add automated tests for the AI outputs. Opinions are flying.

**You say:**
> **Point:** "I think we should add an evaluation step before every release."
> **Reason:** "AI quality can drop silently when we change a prompt or a model."
> **Example:** "On a previous project, a fixed set of test questions caught problems before users saw them."
> **Point:** "So let's build a small test set this sprint and make it a release gate."

**Why it works:** in a noisy discussion, a clear structure stands out. People remember the point because you said it twice.

### Scenario 5: Writing a one-line summary for a long document

**The setting:** You've written a 12-page architecture document. The client's CIO will read only the first paragraph.

**Weak opening:**
> "This document describes the proposed architecture for the reporting modernisation programme, including the context, current state, options considered…"

**Strong opening (SCQA in four sentences):**
> "Today's reports are built from fragile pipelines and often arrive late (situation and complication). The question is how to make them reliable without rebuilding everything (question). We recommend a scheduling layer with automatic checks and alerts, plus one shared report pattern, delivered in three phases over four months (answer). The rest of this document explains the options, costs and risks."

**Why it works:** the CIO can make a decision from the first paragraph.

### Scenario 6: Removing filler words, before and after

**Before (recorded and transcribed):**
> "So basically, um, what we're actually trying to do is, like, kind of make the pipeline more, you know, reliable, basically."

**After:**
> "We're making the pipeline reliable. [pause] Here's how."

**The habit:** when you feel a filler word coming, close your mouth and pause for one second. It feels long to you; it sounds confident to others.

## Related case studies

- [Real-world case studies](#daily-case-studies-real-world), case 3 (NASA Columbia): the key caveat was buried, so decision-makers didn't see it.
- [Real-world case studies](#daily-case-studies-real-world), case 6 (Amazon memos): writing in full sentences forces clear thinking.

## Self-check

- Is the main point the **first sentence** of my last three updates?
- Can I answer "What's your biggest achievement?" in STAR form in under 90 seconds?
- Can I explain RAG, or my current project, to a non-technical friend in 30 seconds?
- How many filler words were in my last recorded practice?

## Sources

- Barbara Minto, *The Pyramid Principle* (SCQA, answer first).
- BLUF: US military writing standard, widely adopted in business writing.
- STAR method: standard behavioural-interview technique used by many employers.
- PREP: common public-speaking structure taught in communication courses.
