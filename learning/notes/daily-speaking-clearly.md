---
title: Speaking clearly · articulation with examples
track: Daily
date: 2026-12-01
summary: Simple structures to make every answer, update and explanation clear, with before-and-after examples you can copy.
---

## In short

Clear speakers do three things: **they say the main point first, they give a few reasons in a clear order, and they stop**. This page gives you five structures that make that easy, and shows each one with a real-life before-and-after example.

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

## Practice exercise

- Rewrite your last three status messages using BLUF.
- Answer "What's your biggest achievement?" using STAR, aloud, in under 90 seconds.
- Explain RAG to a friend who is not technical, using one everyday comparison.

## Sources

- Barbara Minto, *The Pyramid Principle* (SCQA, answer first).
- BLUF: US military writing standard, widely adopted in business writing.
- STAR method: standard behavioural-interview technique used by many employers.
- PREP: common public-speaking structure taught in communication courses.
