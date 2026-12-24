---
title: Start here · One company, three clients
track: Running the project
date: 2026-12-24
summary: The map of the track. Meet NeemTree Digital and its three clients, see the crisis of each of the 16 chapters in one line, and choose the reading order that fits your week.
---

"Sixteen chapters?" asks Rohan, a junior developer, on a busy Monday morning. "When should I read all that?"

"You shouldn't," says Arjun, and turns the list around. "Which of these lines happened to you last month?"

This page is that list. After it, you'll know which chapter helps you this week, and which ones can wait.

## Learning objectives

After reading this page, you'll be able to:

- Say who NeemTree Digital is, and what makes each of its three clients difficult.
- Find the chapter for the problem that you have today.
- Choose a reading order: for a new project, for a project in trouble, or for an interview.
- Use the parts of a chapter so that something changes in your own work.

## In short

Most projects don't fail because of technology. They get into trouble in the places *between* people. A question that nobody asked. A date that nobody checked. A review that nobody really did. A green status that wasn't true.

This track follows one IT service company with three very different clients. In every chapter, something goes wrong that you've probably seen yourself. Then you learn a way to handle it, with a template, the words to say and a complete example. At the end you see what became better, and also what didn't.

The people and companies are invented. The problems are not.

## The company: NeemTree Digital

NeemTree Digital is an IT service company in Jaipur with about 400 people. It has good developers, honest managers and too many open cards on its boards. For example, 18 cards for six people in chapter 5. You'll meet these people most often:

| Person | Job | What you'll learn with this person |
|---|---|---|
| **Arjun** | Solution architect, the main person | To ask the uncomfortable question early |
| **Mohan** | Project manager and Scrum Master | To say "amber" when it is amber |
| **Divya** | Product owner on NeemTree's side, and analyst | To say "yes, and what do we take out?" |
| **Anita** | Head of delivery | To help a project without taking it over |
| **Amit** and **Anjali** | Senior developers | To share what only they know |
| **Rohan** and **Neha** | Junior developers | To say "I don't understand this" aloud |
| **Swati** and **Deepak** | Testing | To ask what happens on a bad day |
| **Suresh** | Operations | To be invited in week one, not in the last week |

Some chapters also need a specialist, such as Simran for design or Nikhil for AI.

## The three clients

Each client is difficult for a different reason. That's why they are here. A way of working that helps one of them can hurt the next one. For example, CarePetal is happy with a release every two weeks. At SteppeStar, a ship brings the test crew on a fixed day, and no sprint can move it.

| | SteppeStar Energy | Harbor & Pine | CarePetal |
|---|---|---|---|
| **Who** | An energy company that makes its gas plant in Central Asia bigger | An asset manager on the US west coast: it invests money for others | A US company that sells software to clinics |
| **What we build** | Online certificates, so that finished systems can be handed over | Reports that must be ready by 6:00 in the morning Pacific time | AI that turns a doctor's visit note into a form |
| **What makes it hard** | Five vendors (NeemTree is one of them), one shared integration, work on site, a fixed first handover | A deadline every day, few shared hours, strict rules | Patient data, AI that can be wrong, a release every two weeks |
| **People there** | **Robert**, head of completions. **Linda**, contracts | **John**, head of investment operations. **Sarah**, compliance | **Mary**, VP product. **David**, CTO. **Lisa**, doctor and adviser |
| **Its favourite question** | "Will it be ready for the handover?" | "What can I use tomorrow?" | "Can we trust it?" |

Read the last line again. None of these questions is about technology. Most client questions aren't.

**Think of it like this:** SteppeStar is a train. It leaves on time, with or without you. Harbor & Pine is a bakery. The bread must be ready every single morning. CarePetal is a clinic's kitchen. Things change quickly, and a small mistake can hurt someone.

## The map of the track

Don't learn this picture. Find the box where your project has trouble today, and start there.

```mermaid
flowchart TB
  A["Set it up<br/>Ch 1 and 2<br/>phases and method"]
  B["Work in a rhythm<br/>Ch 3, 4 and 5<br/>Scrum, stories, flow"]
  C["Work far apart<br/>Ch 6<br/>places and vendors"]
  D["Check the quality<br/>Ch 7, 8, 9 and 10<br/>code, design, screens, release"]
  E["Work with the client<br/>Ch 11 and 12<br/>behaviour and governance"]
  F["Grow the team<br/>Ch 13 and 14<br/>people and measures"]
  G["When it goes wrong<br/>Ch 15 and 16<br/>rescue and cases"]
  A --> B --> D --> G
  A --> C --> D
  E --> G
  F --> G
  B --> E
  B --> F
```

- The upper part is about work: how it starts, flows and gets checked.
- "Work with the client" and "Grow the team" run beside it the whole time. They have no end date, so people forget them first.
- The last two chapters use everything. They're also a good start, if your own project is in trouble now.

## The crisis of each chapter

One line for each chapter. Read the middle column. When you think "I know this", open that chapter first.

| Chapter | The crisis | What you can do after it |
|---|---|---|
| **1** · [From first meeting to handover](#dl-lifecycle) | Eleven days before go-live, operations asks who gets the call when a file is late. Nobody knows | Plan six phases, and the goodbye from week one |
| **2** · [Which method fits?](#dl-method) | One vendor offers no date, another offers a date for something untested. The handover doesn't move | Mix fixed gates with short cycles |
| **3** · [Scrum, one full sprint](#dl-scrum) | Everything is "90% done", and the client can't open anything | Run ten days around one goal |
| **4** · [Stories, slices, ready and done](#dl-backlog) | The feature meets its criteria, and invents an answer about allergies | Write criteria that also cover the bad case |
| **5** · [Kanban and flow](#dl-flow) | The same six people do support and a new project. The project stands still | Limit open work and give an honest forecast |
| **6** · [Teams far apart and many vendors](#dl-distributed) | Five vendors say "our part works", and nothing arrives | Give each connection one owner |
| **7** · [The code review cycle](#dl-code-review) | 1,900 lines get "Looks good", and patient notes land in a log file | Keep changes small, and review them for real |
| **8** · [The architecture review](#dl-arch-review) | 62 slides, five weeks of work, and one question from compliance breaks the design | Get the hard questions in week one, on one page |
| **9** · [The UI and UX review](#dl-ux-review) | A screen pleases everybody in the meeting, but not the people who must work with it | Test with real users and sort problems by harm |
| **10** · [Quality gates and release](#dl-release) | The tests are green, but nobody has ever tried the way back | Decide go or no-go with proof |
| **11** · [Twelve types of client](#dl-clients) | John asks for every detail, every morning. In Arjun's notebook stands one word: "Difficult" | Find the need behind a behaviour |
| **12** · [Status, risks, steering and change](#dl-governance) | Twelve green weeks, and the client finds the truth on site | Report bad news early, with choices |
| **13** · [Build, lead and keep a team](#dl-team) | One person must go home, and only this person knows how to repair the nightly load | Share knowledge before you need it |
| **14** · [Measure performance without harm](#dl-measures) | Teams are compared by points. The points almost double, and nothing changes for the client | Choose few measures that help and don't hurt |
| **15** · [Case study: the red project](#dl-rescue) | A green project fails its first full rehearsal | Lead a rescue, with three decisions of your own |
| **16** · [Six short case studies](#dl-cases) | Six different troubles, two for each client | Practise: decide first, then read what happened |

Then test yourself with the [interview page: 40 questions on delivery and teams](#dl-interview).

> **Note:** each chapter is a separate story. The clients stay the same, but numbers can differ, such as the count of reports, the size of a team or how many vendor connections work. Don't try to join them into one long history. One fact stays the same: from week 12, Arjun is also the integration owner at SteppeStar.

## Where to start

Neha, a junior developer, wants to read everything in one weekend. "On Monday you'll remember one chapter," says Anjali. "So choose which one."

Choose the line that fits your situation. Three or four chapters are enough for one month.

| Your situation | Read in this order |
|---|---|
| A new project starts soon | [1](#dl-lifecycle), [2](#dl-method), [4](#dl-backlog), [12](#dl-governance) |
| The project is late or red | [15](#dl-rescue), [12](#dl-governance), [5](#dl-flow), [10](#dl-release) |
| The team is spread over cities and companies | [6](#dl-distributed), [7](#dl-code-review), [13](#dl-team) |
| You became responsible for people | [13](#dl-team), [11](#dl-clients), [14](#dl-measures) |
| You have an interview next week | [1](#dl-lifecycle), [15](#dl-rescue), [16](#dl-cases), [40 questions](#dl-interview) |
| You have one hour | The "In short" part of any six chapters |

If you have no special problem, start with chapter 1 and read in order. Two chapters a week is a good speed.

## How a chapter helps you

All normal chapters have the same parts. So you can jump. For example, ten minutes before a hard call, read only the sentences to say.

1. **In short** gives the whole idea in one minute.
2. **The story** shows the problem as it feels in real life.
3. The **teaching parts** give steps, tables and sentences to say.
4. **Limit** notes say when the advice doesn't fit. Don't skip them. They're the experience in the chapter.
5. **A worked example** goes back to the story, with a filled template.
6. **Say it in an interview** has spoken answers. Replace our example with your own true one.
7. **Self-check** has three questions for this week.

Reading alone changes little. So use this small routine for each chapter. It takes about 15 minutes after reading. For example, Rohan writes: "On Wednesday I ask Suresh who gets the call at night."

"That's very small," says Rohan.

"That's why it will happen," says Arjun.

```text
ONE CHAPTER, ONE CHANGE
Chapter:
This happened to me too (project, one sentence):
One thing I'll try this week:
With whom, on which day:
How I'll see that it helped:
Result after one week:
```

> **Limit:** try one new thing at a time. A team that gets four new meetings in one week will hate all of them, including the good one.

## Two rules for the whole track

**Nobody in these stories is stupid.** Each mistake looked sensible on the day it was made. For example, "support: later" saves ten minutes in a busy first week. If you read "I would never do that", stop for a moment. Ask what would have to happen on a Thursday evening, so that you do it too.

**Advice is not law.** Some lines come from sources, such as the Scrum Guide or a published study. The page then names the source. Other lines are working practice. For example, the 15 minutes for the daily come from the Scrum Guide. The five days for an inception are only our experience. Your contract, your client and your common sense come first.

## The other track

This track begins when the work is yours. Soon somebody in the team asks: "Who promised the client this date?" The answer is in the second track, [Winning the work](#win-story). It follows the same company from the first request for a proposal to the signature. There you'll also meet a fourth client, a city water company.

Two pages connect the tracks. [From signature to a running team](#win-handover) shows how a sold project becomes a real one. And [Eyes and ears open](#win-radar) shows how a running project can lead to the next one, in an honest way.

For the talks behind the methods, the daily pages help. Good ones to begin with are [stakeholder management](#daily-stakeholder-management) and [difficult conversations](#daily-difficult-conversations).

## Self-check

- Which of the 16 crises did I see in the last three months?
- Which of the three clients is most like mine, and what's its favourite question?
- Which one chapter do I read this week, and with whom will I talk about it?
