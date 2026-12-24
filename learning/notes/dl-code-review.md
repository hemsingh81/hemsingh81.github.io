---
title: Ch 7 · The code review cycle
track: Running the project
date: 2026-12-24
summary: A change with 1,900 lines gets the answer "Looks good", and patient notes land in a log file. You learn the full review cycle with roles and time limits, and see a small change with every comment.
---

Six minutes for 1,900 lines. That's more than five lines in every second, and one of them can hurt somebody. In a code review, a second person reads a change before it joins the product. After this page, you can set up reviews that are quick and find real problems. And people will want to do the next one too.

## Learning objectives

After reading this page, you'll be able to:

- Run the review cycle from the first check to the merge, with a time limit for each step
- Cut a change so that somebody can really read it
- Write comments that say what must change and what is only an idea
- Say hard things about code without hurting the author
- Review code that was written by an AI tool

## In short

A review is a conversation about a **small change**, with a clear end. The author checks the work first and explains the purpose. Machines check format, build and tests. Then a person reads for purpose, safety and errors, in a fixed order. Each comment has a **label**, so the author knows what is a must. The first answer comes within one working day. After two rounds, people talk. The reviewer approves when the change makes the product better, even if it isn't perfect. The goal is healthy code and a team that learns, not a proof of who is smarter.

## The story

CarePetal sells software for clinics in the US. Its AI turns a doctor's visit note into a form. A new version goes out every two weeks. CarePetal's engineers and NeemTree Digital work in the same code.

Neha, a junior developer in Jaipur, opens a change on Monday: 46 files, 1,900 lines (numbers of the story). On Tuesday nobody has looked. On Wednesday, Neha asks in the channel. Amit, a senior developer, writes: "It's on my list." On Thursday evening it is still waiting, and the release is on Friday.

At 21:40 Amit opens it, scrolls for six minutes and writes: "Looks good to me." The change goes live.

On Tuesday, David, CTO of CarePetal, calls Arjun, the solution architect.

"I'm looking at our log files," David says. "I can read a patient's visit note in them. The full text. Who reviewed this?"

Arjun opens the change. It's one line in file 31.

"One of us approved it," Arjun answers. "But I think nobody *reviewed* it."

Later, Amit is honest: "I saw 1,900 lines and I was tired. I trusted Neha."

Neha is quiet for a moment. "And I trusted that you would find my mistakes."

David stops all merges for a day. "I don't want more reviewers," David says. "I want to know what a review *is* here."

## Words you need

| Word | Simple meaning |
|---|---|
| Pull request (PR) | A proposed change that others read before it is added |
| Author | The person who made the change and stays responsible for it |
| Merge | Add the change to the main code |
| Diff | The view that shows old and new lines |
| Blocker | A problem that must be solved before the merge |
| Nit | A very small point; the author may ignore it |
| Round | One pass: comments from the reviewer, answers from the author |
| Code owner | A person who must look at changes in one part of the code |
| Feature flag | A switch that keeps new code off until we turn it on |
| Self-review | The author reads the change before anyone else does |

## Key takeaways

- **Small changes** get real reviews. Big ones get "Looks good".
- The author does the first review.
- Labels on comments remove most of the fights.
- Set time limits: first answer in one working day, at most two rounds in writing.
- Approve when the change makes the code better. Perfect isn't the measure.

## The whole cycle, with roles and time limits

Arjun draws the new cycle for David.

"Nine boxes for one change?" asks David.

"Count the minutes, not the boxes," says Arjun. "Most of the time is waiting. And from now on, waiting has a limit."

```mermaid
flowchart TB
  A["Agree the plan<br/>10 minutes, before the code"] --> B["Author checks own change<br/>15 minutes"]
  B --> C["Machines check<br/>build, tests, secrets"]
  C -->|red| B
  C -->|green| D["First review<br/>within 1 working day"]
  D -->|comments| E["Author answers each comment<br/>within 1 working day"]
  E --> F{"Still open after<br/>two rounds?"}
  F -->|yes| G["Talk for 15 minutes<br/>and write the result"]
  F -->|no| H["Approve and merge<br/>same day"]
  G --> H
  H --> I["Watch it live<br/>author, first day"]
```

Read the column with the limits first. They're our own rules, and the 15 minutes of self-review are the ones that people like to skip:

| Step | Who | Limit | Result |
|---|---|---|---|
| Plan | Author and reviewer | 10 min | Risky points are known early |
| Self-review | Author | 15 min | Text says what, why and how it was tested |
| Machine checks | Pipeline | about 10 min | Format and simple errors are off the table |
| First review | One reviewer | Starts within 1 working day, 60 min at most | Labelled comments |
| Second look | Code owner, only for patient data, login or database | 1 working day | Second approval |
| Answers | Author | 1 working day | Fixed, or answered with a reason |
| Decision | Reviewer; if they disagree, the technical lead | Same day | Merge or stop |

Google's public guide gives the same limit for a first answer: one business day at most. But don't break your concentration for it. "I look at 11:00 and at 16:00," says Amit. "In between, I'm allowed to think."

Between Jaipur and the US, one round can cost a day. For example, Neha asks in the evening, David answers in Neha's night, and Neha reads it the next morning. So approve with small open points when you trust the author to fix them: *"Approved. Please fix the two small points before you merge."*

> **Limit:** an emergency fix at night may skip the wait but not the review. One person looks at it live, and the full review follows the next working day.

## Make changes small enough to read

How small? A study of Google in 2018 found a median of 24 changed lines, one reviewer, and under four hours for the full review. Google's guide says that about 100 lines are usually fine and 1,000 are usually too many. An older study for a maker of review tools advises 200 to 400 lines at a time, and no more than 60 to 90 minutes.

Our rule: **under 300 lines, one purpose**. Four ways to cut:

1. **Clean first, change second.** Moving and renaming goes into its own PR.
2. **Database first, then logic, then screen,** each one safe on its own. This is for PRs. A [story](#dl-backlog) still goes through all layers.
3. **Hide unfinished work** behind a feature flag. For example, the new button is already in the code, but no doctor sees it.
4. **One rule per PR.** "Also fixed the date format" is a second PR.

"And if I have 320?" asks Neha.

"Then you have 320," says Amit. "The number is there to make you think, not to make you cry."

As a reviewer, say it word for word: *"I want to read this properly, and I can't do that with 1,900 lines. Can we cut it into three? I'll help you to find the places, now, for ten minutes."*

> **Mini-challenge:** a PR has 900 lines, but 820 of them are generated by a tool from one schema file. Too big?

<details><summary>Answer</summary>

No, if the PR says so. Review the schema file and the 80 written lines. Check that the generated part really comes from the tool.

</details>

## Read in a fixed order

Neha watches Amit during a review and is surprised. "You haven't opened the code yet."

"Not yet," says Amit. "I used to start at line 1. After twenty comments on names, I had no energy left for the dangerous part."

So go from big to small:

1. **Purpose.** Read the text. Should this change exist?
2. **Tests.** They show what the author expected, and what the author forgot.
3. **Danger points.** Who may call this, for example also the front desk of the clinic? Which data goes where? What if it runs twice? What if the other system is slow?
4. **The rest.** Logic, names, comments.

If the idea is wrong at point 1, stop and call. Don't write 30 comments on code that will go away.

A study at Microsoft in 2013 looked at 570 review comments. 29% were about improving the code and 14% were about defects. So a review is not a safety net that catches everything. You still need [tests and quality gates](#dl-release).

## Write comments that help

Each comment has a label, the place, the reason and, if you can, a way out.

| Label | Meaning | Must the author change it? |
|---|---|---|
| **Blocker** | Wrong, unsafe or against a rule | Yes |
| **Question** | I don't understand, or I'm not sure | Answer it |
| **Idea** | I think this is better | Author decides |
| **Nit** | Tiny | Author decides |
| **Good** | Please do this again | No |

"Everything that I find feels like a blocker," says Neha. Amit draws three questions, and most of Neha's blockers become ideas:

```mermaid
flowchart TB
  A{"Can it harm users,<br/>data or the release?"} -->|yes| B["Blocker"]
  A -->|no| C{"Do I understand it?"}
  C -->|no| Q["Question"]
  C -->|yes| D{"Is the gain clear?"}
  D -->|yes| I["Idea"]
  D -->|no| N["Nit, or say nothing"]
```

Talk about the code and its effect, not about the person:

| Hard to hear | Same point, better |
|---|---|
| "Why did you do it like this?" | "What happens here if the note is empty?" |
| "You forgot security again." | "Blocker: a user from another clinic can open this visit." |
| "This is a mess." | "I needed three tries to follow this. Can we split it into two methods?" |
| "Obviously wrong." | "I expected 409 here, because the form already exists. Did I miss something?" |

Is it bigger than one PR, for example the same gap three times? Say it in a private talk, with an example and an offer: *"In the last three changes, the check for the clinic was missing. I think a short list would help. Shall we write it together today?"* More on this in [feedback](#daily-feedback).

And as an author: *"Good catch, fixed"* or *"I kept it, because …"* are complete answers. Silence is not.

> **Limit:** kind doesn't mean soft. If patient data is at risk, write "Blocker" in the first word. A polite hint that nobody understands is not kind.

## Code from an AI tool needs an owner

CarePetal's engineers use AI tools, and so does NeemTree. "We write twice as much code now," says David. "And who reads twice as much?" asks Arjun. So they agree on four short rules:

- The person who opens the PR **owns every line** and can explain it without the tool.
- Use only tools that the client allows. Never paste patient data, passwords or keys into them.
- AI may give the first comments. A person approves.
- Look extra carefully at libraries that don't exist, missing access checks, and tests that check nothing. For example, a test that only asks if there is *an* answer is also green for a wrong one.

What do we know from research? A 2026 study of 33,596 PRs made by coding agents in public projects found that 71.5% were merged. Larger ones were merged less often. Another 2026 study, of 300 open-source projects, counted 11.8% more review rounds for AI-written code. The technical setup is in [Testing and code review with agents](#agentic-testing-review).

> **Mini-challenge:** you ask: "Why is there a retry here?" The author says: "The tool wrote it." What do you do?

<details><summary>Answer</summary>

Don't approve yet. Stay friendly: "Let's find out together what happens if it runs twice." If nobody can explain the retry, take it out.

</details>

## A worked example

**First, the leak itself.** Patient text in a log is a privacy incident, not only a bug. On the same day, Arjun and David inform the people for security and privacy on both sides. They stop the logging, close the access to these logs and note who could read them. Nobody deletes the logs alone. CarePetal's legal team decides what the law and the contracts ask for.

Then the team takes the big change back. One week later, Neha brings the same work again, cut into five PRs. Number two makes a draft form from a visit note. Neha has left the old code as it was, because the team wants to see what a real review finds.

**The author's text**

> - **What:** new endpoint that creates a draft form for a visit.
> - **Why:** the doctor gets a draft right after the visit.
> - **Tested:** happy path by hand. **Not sure about:** a second click on the button.

**The change (C#, 10 lines)**

```csharp
app.MapPost("/visits/{visitId}/draft", async (int visitId, ClinicDb db,
    FormWriter ai, ILogger<Program> log) =>
{
    var v = await db.Visits.FindAsync(visitId);
    log.LogInformation("Making draft for note: {Note}", v.Note);
    var d = await ai.WriteFormAsync(v.Note);
    db.Drafts.Add(new Draft { VisitId = visitId, Json = d });
    await db.SaveChangesAsync();
    return Results.Ok(d);
});
```

**Round 1: Amit, 25 minutes**

| No. | Line | Comment |
|---|---|---|
| 1 | Text | **Good:** you named the point you're not sure about. I looked there first. |
| 2 | `LogInformation` | **Blocker:** this writes the visit note into the log. Many people can read logs. Please log the visit ID only. |
| 3 | `FindAsync` | **Blocker:** any caller with a visit ID gets a draft, also for another clinic. Please search by visit *and* clinic, and require a login. |
| 4 | `v.Note` | **Blocker:** if the visit doesn't exist, `v` is null and the user sees error 500. 404 is clearer. |
| 5 | `Drafts.Add` | **Question:** what happens on a second click? I think we get two drafts and pay for the AI twice. |
| 6 | `WriteFormAsync` | **Idea:** pass a `CancellationToken`, so we stop when the user leaves. |
| 7 | `v`, `d` | **Nit:** `visit` and `form` are easier to read. |

Then Amit calls Neha for five minutes, because three blockers look worse in writing than they are: *"The structure is right. The three blockers are all things nobody told you. I'm adding them to our checklist."*

Neha takes a screenshot of the review. Not of the blockers. Of comment 1.

**Neha's answers:** 2, 3, 4, 6 and 7 fixed. On 5: *"Yes, two drafts. Now a saved draft is returned, and the database allows only one draft per visit."*

**The new version (17 lines)**

```csharp
app.MapPost("/visits/{visitId}/draft", async (int visitId, ClaimsPrincipal user,
    ClinicDb db, FormWriter ai, ILogger<Program> log, CancellationToken ct) =>
{
    var clinicId = user.FindFirstValue("clinic_id");
    var visit = await db.Visits.SingleOrDefaultAsync(
        x => x.Id == visitId && x.ClinicId == clinicId, ct);
    if (visit is null) return Results.NotFound();

    var saved = await db.Drafts.SingleOrDefaultAsync(x => x.VisitId == visitId, ct);
    if (saved is not null) return Results.Ok(saved.Json);

    log.LogInformation("Making draft for visit {VisitId}", visitId);
    var form = await ai.WriteFormAsync(visit.Note, ct);
    db.Drafts.Add(new Draft { VisitId = visitId, Json = form });
    await db.SaveChangesAsync(ct);
    return Results.Ok(form);
}).RequireAuthorization();
```

Neha adds four tests: normal case, second click, other clinic (404), no login (401).

**Round 2: David as code owner for patient data, 10 minutes**

> "Approved. **Question** for later: two clicks in the same moment. The database stops the second draft, but that user sees an error. Fine for now. Please make a ticket."

From opening to merge: one working day and two hours. What still isn't perfect: the ticket is open two weeks later, and one CarePetal team still sends PRs with 800 lines. David now shows the time to the first answer each week, by team and never by person.

**The checklist to copy**

```text
AUTHOR, before you ask
[ ] One purpose, under 300 lines
[ ] Text: what, why, how tested, what I'm not sure about
[ ] I read my own diff once, slowly
[ ] I can explain every line, also the lines from an AI tool

REVIEWER, in this order
[ ] Purpose: should this change exist?
[ ] Tests: do they fail if the code is wrong?
[ ] Access: who may call this? Only their own data?
[ ] Private data: not in logs, errors or messages to other systems
[ ] Twice, empty, slow, missing: what happens?
[ ] Database change: can we go back?
[ ] New library: needed, real, licence allowed?
[ ] If it fails live: who sees it, how do we switch it off?
[ ] Each comment has a label. At least one honest "Good"
Decision: approve / approve with small points / talk first
```

## What goes wrong

The first line is Amit's Thursday evening. "I'll read it properly tomorrow" is how the second one starts:

| Mistake | What you see | What to do |
|---|---|---|
| Changes are too big | "Looks good" after six minutes | Cut them, and help to cut |
| One senior reviews everything | A queue at one desk | Pairs that change every sprint |
| No labels | The author changes everything, or nothing | Agree the five labels |
| Reviews used to rate people | People hide problems | Never use comment counts in a [performance talk](#dl-measures) |

## Say it in an interview

**How do you organise code reviews in a team?**

> "I start with size, because nobody can read a thousand lines well. We agree on one purpose per change and about three hundred lines. The author checks it first, and machines check format and tests. Then one reviewer answers within one working day. Comments carry a label, so everybody knows what is a must. After two rounds we talk. For risky parts, like patient data, a second owner looks too. I watch the waiting time by team, never by person."

Put your own example here: a team where reviews took days, and what you changed first.

**A senior developer writes hurtful comments. What do you do?**

> "I talk to the person alone and soon. I bring one real comment and describe its effect: the junior stopped asking questions. Often the technical point is right, and I say that. Then we rewrite the comment together, so that it speaks about the code and gives a reason. For the whole team I introduce labels, and I show good comments of my own. If it continues, it's a matter for a serious talk, because it costs us people."

Put your own example here: a talk about tone with a strong specialist. Leave out the name.

**How do you review code written by AI?**

> "The same way, but with more care at some points. The person who opens the change owns it and must be able to explain each line. I ask for small changes, because a tool can produce more than we can read. I look first at access checks, private data, unknown libraries, and tests that check nothing. An AI reviewer may give the first comments, and that saves time. But a person decides, because only a person knows the purpose and carries the responsibility."

Put your own example here: an AI-written change where the review found something important.

## Check your understanding

**1. When should a reviewer approve a change that isn't perfect?**

<details><summary>Answer</summary>

When it clearly makes the code better and no blocker is open. Small points can follow.

</details>

**2. Two rounds are over and you still disagree. What now?**

<details><summary>Answer</summary>

Talk for 15 minutes and write the result into the PR. If there's still no agreement, the technical lead decides the same day.

</details>

**3. Why do you read the tests before the code?**

<details><summary>Answer</summary>

They show what the author expected and which cases are missing.

</details>

**4. Which two blockers in the example concern patient data?**

<details><summary>Answer</summary>

The visit note in the log, and the missing check for the clinic.

</details>

## Self-check

- How long did my team's last five changes wait for a first answer?
- Do my own comments show clearly what is a must?
- When did I last write "Good" with a reason?

## Sources

- Google engineering practices: [the standard](https://google.github.io/eng-practices/review/reviewer/standard.html), [speed](https://google.github.io/eng-practices/review/reviewer/speed.html), [small changes](https://google.github.io/eng-practices/review/developer/small-cls.html), [comments](https://google.github.io/eng-practices/review/reviewer/comments.html).
- [Modern Code Review: A Case Study at Google, 2018](https://research.google/pubs/modern-code-review-a-case-study-at-google/): the median values.
- [Bacchelli and Bird, Microsoft, 2013](https://web.eecs.umich.edu/~weimerw/2018-481/readings/codereview.pdf): what review comments are about.
- [SmartBear, best practices for code review](https://smartbear.com/learn/code-review/best-practices-for-peer-code-review/): 200 to 400 lines. The publisher sells review tools.
- [When AI Teammates Meet Code Review, 2026](https://arxiv.org/abs/2602.19441) and [Human and AI review conversations, 2026](https://arxiv.org/abs/2603.15911).
