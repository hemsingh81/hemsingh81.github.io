---
title: Ch 1 · From first meeting to handover
track: Running the project
date: 2026-12-24
summary: The six phases of a client project, from the first talk to the day you leave. What each phase must answer, who leads it, what the architect does, and how to prepare the end from the first week.
---

Think of your last project. Who runs that system today, and on which day did you first talk to this person? If you have to think for a long time, you aren't alone. After this page, you can plan a client project in six phases, from the first meeting to the day you leave.

## Learning objectives

After reading this page, you'll be able to:

- Name the six phases of a client project and the one question each phase must answer.
- Choose what the architect does, and does not do, in each phase.
- Run a short inception that ends with a plan people believe.
- Check with one page if a phase is really finished.
- Plan support, hypercare and handover before the build starts.

## In short

A client project has six phases: **discovery, inception, build, release, hypercare and exit**. Each phase answers one question. If you can't answer it with proof, you aren't finished, whatever the calendar says.

The phases aren't walls. In a good project the first small release comes early, and learning continues during the build. But the order of the *questions* stays the same. It begins with "is it worth doing?" and ends with "can the client live without us?"

The architect is busy in all six. The question that people forget most, "who runs this after us?", belongs in week one.

## The story

It is Thursday evening in Jaipur. In eleven days, the first 4 of 14 new morning reports go live at **Harbor & Pine**. Harbor & Pine is an asset manager on the US west coast. Its reports must be ready by 6:00 in the morning Pacific time, before the market opens.

The mood is good. The four reports are built, and Swati's tests are green. Mohan, the project manager, opens the last point of the call: "Support". It has five minutes.

Suresh from operations speaks for the first time. "One question. On the first Monday, the data file is late. It's 4:30 in the morning for the client. Who gets the call?"

Silence. Then three people talk at once.

"Your team, I thought," says Arjun, the architect.

"My team has never seen this system," says Suresh. "We have no access. We have no runbook. I heard the go-live date today."

John, head of investment operations at Harbor & Pine, is still on the line. "Wait. I told my managers that you support this. It's in my slides."

"Is it in the contract?" asks Mohan.

John looks. "It says *knowledge transfer to be agreed*."

Nobody lied, and nobody was lazy. In the first month, somebody wrote "support: later" on a board. Now it is later.

After the call, Arjun writes one line in a notebook: "We finished the build. We didn't finish the project." This chapter is about the difference.

## Words you need

| Word | Simple meaning |
|---|---|
| Discovery | A short time to understand the problem before you promise a solution |
| Inception | A short time to agree goal, scope, first design, team and plan |
| Assumption | Something we believe but haven't checked |
| Thin slice | A very small piece that works from start to end |
| Go/no-go | The meeting where one person decides if we release |
| Hypercare | Extra support straight after go-live, with the project team still there |
| Runbook | Written steps for normal work and for known problems |
| Shadowing | A new person watches while an experienced person does the work |
| Reverse shadowing | The new person does the work, and the experienced person watches |
| Exit criteria | Facts that must be true before a phase ends |

## Key takeaways

- Every phase has **one question**. Proof ends a phase, not a date.
- Discovery may end with "**no, don't build this**". That's a good result.
- Build a **thin slice** first. It tests the risky connections while there's still time.
- Name the **future owner** of the system early, and invite this person.
- Agree the **end of hypercare** in facts before go-live.

## The six phases and their questions

Read the third column first. It names the proof, and that's where people disagree. The lengths are common practice for a medium project, not a rule.

| Phase | The question | You're finished when | Often takes |
|---|---|---|---|
| **1. Discovery** | What is the real problem, and is it worth solving? | The owner agrees with the problem in writing, with a rough size | 2 to 8 weeks |
| **2. Inception** | How will we do it, with whom, and what comes first? | Goal, scope, first design, risks, team and first release are agreed | 1 to 3 weeks |
| **3. Build** | Does it work, piece by piece? | Real users have tried working pieces, and the needed scope is done | Months |
| **4. Release** | Can we put it live safely? | One person said "go", based on criteria agreed earlier | Days to weeks |
| **5. Hypercare** | Is it stable in real life? | The exit criteria are met | 2 to 8 weeks |
| **6. Exit** | Can the client live without us? | The new owner has run it alone, and access is closed | 2 to 6 weeks |

On the day after the call, Arjun draws this table on the wall. Suresh reads it from top to bottom.

"In which phase do you need me?" asks Suresh.

"Until yesterday I thought, in five and six," says Arjun. "Now I think, in all of them."

"Good. I heard about it at the end of three."

Now the same phases as a picture. Look for the two arrows that go back to the build.

```mermaid
flowchart TB
  D["1 Discovery<br/>Worth solving?"]
  I["2 Inception<br/>How, who, what first?"]
  B["3 Build<br/>Does it work?"]
  R["4 Release<br/>Safe to go live?"]
  H["5 Hypercare<br/>Stable in real life?"]
  E["6 Exit<br/>Can they live without us?"]
  STOP["Stop with thanks<br/>and a short report"]
  D -->|yes| I
  D -->|no| STOP
  I --> B
  B --> R
  R -->|next slice| B
  R --> H
  H -->|serious problem| B
  H --> E
```

- Discovery has two good ends: go on, or stop.
- Build and release form a loop. After the third small release, nobody is nervous any more. After one big release, everybody is.
- Hypercare can send work back to the build. So keep some developers free. Often they've already gone to the next project.

Other organisations use other names. The UK government's service manual speaks of discovery, alpha, beta, live and retirement. It says that four to eight weeks is typical for discovery, and that it's no failure to stop after it.

> **Limit:** a two-week change to a running system doesn't need six phases. For a new column in a report, for example, ask the six questions in one hour, write half a page, and start.

## Who leads and what the architect does

Most architects know what to do. The last column is harder, because it says what to leave alone.

| Phase | Leads | The architect does | The architect avoids |
|---|---|---|---|
| Discovery | Product owner | Listens, draws today's system, finds the data owners, names the big risks | Selling a favourite technology |
| Inception | Project manager and architect together | First design on one page, quality needs with numbers, list of risky connections, first decision records | A complete design of everything |
| Build | Product owner for *what*, team for *how* | Pairs on the hard part, reviews design changes, keeps the thin slice working | Becoming the only person who understands it |
| Release | Project manager | Checks rollback, monitoring and security approval | Discussing new features |
| Hypercare | Project manager with operations | Finds causes, not only quick repairs | Repairing alone at night, without a note |
| Exit | Operations, as the new owner | Explains *why* it was built so, hands over open risks honestly | Sending 200 pages and saying goodbye |

A **decision record** is a one-page note: what we decided, why, and what we gave up. For example: "We look for the file every ten minutes. That's simple, but we can notice it ten minutes late." See [the architecture review](#dl-arch-review).

One person should be there in all six phases: the person who will **own the system after you**. In the story this was Suresh, and nobody had asked Suresh.

Say this in the first week, word for word:

> "Who will get the call when this breaks one year from now? I'd like to invite that person to our design talks from today."

> **Mini-challenge:** in discovery, the client's manager says: "We know the problem. Skip this and start coding on Monday." What do you answer?

<details><summary>Answer</summary>

Don't fight about the word "discovery". Offer something small: "Good, then it will be quick. Give me three days and four people who do this work. You get one page: the problem, the size and the three biggest risks. If it only confirms what you know, we start on Thursday."

</details>

## Discovery and inception: agree before you build

**Discovery** looks at the problem. Talk to the people who do the work, not only to their manager. Watch one real morning. Ask for real files, including the bad ones. For example, ask for the file from the last morning when the numbers were wrong.

Useful questions in discovery:

1. "Show me how you did this yesterday."
2. "What happens when it's late or wrong? Who notices first?"
3. "Which part would you never change?"
4. "What was tried before, and why did it stop?"
5. "Who can say no to this project?"

Never skip the fourth question. Few clients talk about a bad experience if you don't ask, and then you repeat it. See [Twelve types of client](#dl-clients).

**Inception** turns the problem into a plan. Five working days are often enough for a medium project, if the right people are free. This is one possible week:

| Day | Topic | Result on paper |
|---|---|---|
| 1 | Goal, people, what success means | One sentence with a number and a date |
| 2 | Scope: in, out, not decided | A list with three columns |
| 3 | First design and risky connections | One picture, five biggest risks |
| 4 | First release and way of working | A thin slice, a calendar, a [method](#dl-method) |
| 5 | Team, support, budget range, open points | One-page plan, read aloud and corrected together |

The column "**out**" is the most useful one. People remember a talk as a promise. For example, somebody says "an app would be nice" on day 2. In month three, the client asks where the app is. So write: "We talked about mobile. It is out of the first release."

End day 5 with this sentence: "Please read the page and tell me what is wrong with it." It brings more answers than "Do you agree?"

> **Limit:** sometimes the contract, scope and price were fixed before anyone asked these questions. Then run the inception anyway, as a check of the assumptions. Each wrong assumption becomes a risk or a change request, in writing, in the first month. [From signature to a running team](#win-handover) covers this start.

## Build and release: small pieces, early proof

In the build, the first goal isn't a finished feature. It's a **thin slice**: one tiny piece that goes through every system, up to the user's screen.

For Harbor & Pine this was one report, with one number, for one fund (a pot of money from many investors). It looked poor. But it proved that the data file arrives, the login works and the network is open. Such things cost weeks when you find them late. For example, one closed network port can wait for the signature of a person who is on holiday.

During the build, ask three questions every two weeks:

1. What can a real user do today that they couldn't do two weeks ago?
2. Which big risk is smaller now, and how do we know?
3. Is the future owner still with us?

A good release needs four things: criteria agreed weeks before, a tested way back, one person who decides, and a written decision. [Quality gates and release](#dl-release) explains each one.

> **Mini-challenge:** your build is "80% done", but no user has touched it, and the connection to the client's main system isn't tested. What is the honest status?

<details><summary>Answer</summary>

Say: "Much is built, little is proven. The connection to the main system is our biggest risk. We test it with one record by next Friday, before we build more screens."

</details>

## Hypercare and exit: plan the goodbye early

**Hypercare** is the time straight after go-live when the project team stays close. There is no official length. One vendor guide speaks of two to eight weeks. The **exit criteria** matter more: facts that say when it's over. Without them, hypercare becomes free support without an end. For example, "when it's stable" is a feeling. "Ten working days without a late report" is a fact.

Handover is training, not a folder of documents. Three steps work well:

```mermaid
sequenceDiagram
  participant P as Project team
  participant O as Operations
  participant C as Client owner
  P->>O: Step 1 Explain and show, runbook in hand
  O->>P: Questions, gaps in the runbook
  Note over P,O: Step 2 Shadowing<br/>operations watches real mornings
  Note over P,O: Step 3 Reverse shadowing<br/>operations works, project team watches
  O->>P: We solved these cases alone
  P->>C: Proof against the exit criteria
  C-->>O: You own it now
  P->>C: Access closed, open risks listed
```

- The runbook gets better in every step, because the new people find its gaps.
- In step 3 the experienced person must keep quiet. That's difficult, and it's the point.

One morning in step 3, an operator at NeemTree reads "case 4" in the runbook and opens case 5. Arjun breathes in.

"Don't," says Suresh.

Arjun says nothing for two long minutes. Then the operator finds the mistake alone. After that, case 4 gets a better title.

Copy this one-page check. Use it at the end of any phase:

```text
PHASE CHECK               Project:            Date:
Phase we want to leave:
The question of this phase:
Our proof (link, number, name of the user):
Still open              | Owner | Date | Danger if we go on
1.
2.
Who runs it after us:         Was this person in the room?  yes / no
Decision:  go on / go on with conditions / stay / stop
Decided by:
```

> **Limit:** if your own company runs the system after go-live, there's no real exit. Do the handover anyway, from the project team to the support team. The project people will leave one day.

## A worked example

Back to Harbor & Pine, on the Friday after the call (numbers of the story). Mohan and Arjun fill in the phase check.

```text
PHASE CHECK               Project: Morning reports, first 4      Date: Friday, day -10
Phase we want to leave:   Build
The question:             Does it work, and is the needed scope done?
Our proof:                All 4 reports match the old ones for 10 mornings in a row
Still open                        | Owner  | Date    | Danger if we go on
1. No support team trained        | Suresh | day +4  | High: late reports, nobody reacts
2. No runbook                     | Arjun  | day -5  | High
3. No access for operations       | Mohan  | day -5  | High
Who runs it after us: Suresh      Was this person in the room?  no
Decision:  we propose: go on with conditions, go-live one week later
Decided by: John, answer needed by Tuesday
```

First Mohan calls Anita, the head of delivery, because the extra week costs NeemTree money.

"Whose mistake is it?" asks Anita.

"Ours."

"Then we pay for the week, and we say so in the mail."

Mohan writes to John the same day, with a choice:

> **Subject: Morning reports: we recommend go-live one week later**
>
> John, the reports are correct. Support is not ready, and that's our mistake: we should have raised it in the first month.
>
> **Option A:** go live on the planned Monday. If a file is late, two project people react, without a runbook.
>
> **Option B:** go live one week later, with access, a runbook and some practice for operations. The old reports keep running, so your team loses nothing.
>
> We recommend B, and we pay the extra effort. Could you decide by Tuesday, 10:00 your time?

John isn't happy. "I have to tell my managers a new date," says John. "I want to do that only once. So, B." Next, Arjun and Suresh look at the clock. The data file normally arrives at 2:30 in the morning Pacific time. In winter, India is 13.5 hours ahead. So 2:30 is 16:00 in Jaipur, and the 6:00 deadline is 19:30. The dangerous three and a half hours are an ordinary late shift for Suresh's team. (In summer, one hour earlier.) "And I was already looking for people who like the night," says Suresh.

They agree this plan:

| When | What | Proof |
|---|---|---|
| Week before go-live | Runbook with 9 problem cases, access for 3 operators | Operators can log in and find each case |
| Hypercare, weeks 1 and 2 | Operations watches, project team works | Runbook corrected every day |
| Hypercare, weeks 3 and 4 | Operations works, project team watches | Incidents solved without help |
| Exit | Meeting with John: go through the criteria | John signs the page |

The exit criteria are: 10 working days in a row without a late report through our fault, no critical problem open, and at least 5 incidents solved by operations alone.

**What happened.** On morning 12, the file from the data platform came late. The operator opened case 2 of the runbook, called the platform's support and told John's team at 4:10. The reports were ready at 5:48. In four weeks, 18 of 20 mornings were on time. The two late ones had their cause at the data platform, and John knew before 5:00 both times. Operations solved 6 incidents alone. John signed for these four reports. The full set of 14 came later, and [that go-live](#dl-release) had a different surprise.

**What still isn't perfect.** Operations has practised only 7 of the 9 cases. And one calculation is still understood by only one developer. Both points stand on the exit page, with a name and a date.

## What goes wrong

Which of these did you see last? Most of them begin months before anybody notices.

| Mistake | What you see | What to do |
|---|---|---|
| Discovery is a sales meeting | You hear only managers, and everybody agrees | Watch one real user for one hour |
| Inception ends without "out of scope" | "But we talked about it" in month three | Write the "out" list and read it aloud |
| The risky connection comes last | Everything is green until the last month | Build the thin slice first |
| Operations hears about it at go-live | "Who gets the call?" | Invite the future owner from week one |
| Hypercare has no end | The project team does free support for months | Agree exit criteria before go-live |
| Access stays open after the exit | Old accounts, a finding in the next audit | Make "access closed" part of the exit |

## Say it in an interview

**1. "How do you run a project from start to end?"**

> "I think in six questions. Is the problem worth solving? How will we do it, and with whom? Does it work, piece by piece? Can we go live safely? Is it stable? And can the client live without us? For each one I want proof, not a date. I start with a thin slice through all systems, because the connections are the biggest risk. And I invite the future support owner in the first week, so that the handover is training and not a surprise."

Put your own example here: a project that you saw from the first talk to the handover, with one phase you'd do differently today.

**2. "What does an architect do after the design is finished?"**

> "The design is never finished on paper, so I stay with the team. During the build I work on the hardest part together with a developer, and I check that the first small slice keeps working. Before release I look at the way back, the monitoring and the security approval. In hypercare I look for causes, not only quick repairs. At the end I explain to the new owner why we built it this way, and which risks are still open."

Put your own example here: a time when you were useful in the late phases, for example an incident after go-live.

**3. "Tell me about a go-live that you moved."**

> "Close to a go-live, we found that the support team wasn't trained. The software was correct, but nobody could have reacted to a late file. We told the client the same day, said that it was our mistake, and gave two options with a clear recommendation. The date moved by one week, the old system kept running, and support practised the likely problems. The client was annoyed for a day. After that, they trusted our dates more."

*This example comes from the story. Replace it with a true one of your own.*

Put your own example here: a date you moved, or a warning you gave, with the options that you offered. Keep the client's name out.

## Check your understanding

**1. What ends a phase?**

<details><summary>Answer</summary>

Proof that answers the question of the phase, not the calendar. If something is missing, you can go on with conditions. Then each open point has an owner and a date.

</details>

**2. Why is "stop" a good result of discovery?**

<details><summary>Answer</summary>

The client learned cheaply that the problem is too small, or that the solution costs more than it brings. After six months of building, the same lesson is expensive.

</details>

**3. What's the difference between shadowing and reverse shadowing?**

<details><summary>Answer</summary>

In shadowing, the new person watches the experienced one. In reverse shadowing, the new person does the work and the experienced one watches. Only the second one proves that the handover worked.

</details>

**4. Hypercare was planned for four weeks. In week four, the critical problem list isn't empty. What now?**

<details><summary>Answer</summary>

The exit criteria aren't met, so hypercare goes on for the open part. Tell the client what is missing and when you expect it. Stable parts can be handed over now.

</details>

## Self-check

- Who will own my current system after us, and when did I last talk to this person?
- Which question of our present phase can I not answer with proof?
- Is there a written list of what's out of scope, and has the client read it?

## Sources

- UK Government Service Manual: [How the discovery phase works](https://www.gov.uk/service-manual/agile-delivery/how-the-discovery-phase-works) and [Agile delivery](https://www.gov.uk/service-manual/agile-delivery): the names of the phases, the typical length of discovery, and stopping after it.
- LeverX: [SAP hypercare](https://leverx.com/blog/sap-hypercare): a vendor guide with the two-to-eight-week window and examples of exit criteria.
- The other lengths, templates and steps are working practice, not research.
