---
title: Chapter 13 · Agents on legacy codebases
track: Agentic SDLC
date: 2026-12-01
summary: ApexBank's Arjun uses Claude to understand and modernise a 20-year-old .NET Framework core and its COBOL batch, one small part at a time. You see why understanding and tests come before any change, and how SwiftLaunch saves a service that nobody remembers.
---

In an old house, there's a switch behind a door. Nobody knows what it does, so nobody dares to touch it. Many companies have programs like that, and one day somebody must change them. After this chapter, you can find out what old code does, record it in tests, and then change it piece by piece.

## Learning objectives

After reading this page, you'll be able to:

- Explain why legacy code is both a good and a risky place for agents.
- Follow the loop of understand, pin, change and verify.
- Write characterisation tests before you change anything.
- Plan a migration that moves one small piece at a time.

## In short

Legacy code (old code that the business still depends on) is where agents help most **and** fail most.

Why they help:

- they read faster than any human;
- they never get bored while following a chain of function calls;
- they happily write the tests that nobody had time to write.

Why they fail:

- they do not know *why* the code is the way it is;
- an old repo with no tests gives them nothing to check their own work against.

The order that works never changes:

1. **Understand first.**
2. **Record today's behaviour** with characterisation tests (tests that record what the code does now).
3. **Change one seam at a time** (a seam is a place where you can separate one part from the rest).
4. **Check every step against the old system.**

Keep the people who know the history involved. The most important facts about a 20-year-old system are not in the code.

## Words you need

| Word | Simple meaning |
|---|---|
| Legacy code | Old code with few tests, that few people understand, and that the business still needs |
| Characterisation test | A test that records what the code does today |
| Golden master | A saved file of approved outputs. New outputs must match it. |
| Test coverage | The share of code lines that the tests run |
| Seam | A place where you can change or replace one part without changing the rest |
| Strangler fig | Replacing an old system piece by piece while it keeps running |
| Parallel run | Running old and new side by side and comparing the results |
| Reconciliation | Comparing two sets of numbers to check that they agree |
| Batch | A job that processes many records together, often at night |
| COBOL | An old programming language that banks still use on mainframes (large central computers) |
| Context window | The most text a model can read at one time |
| Subagent | A helper agent with its own separate context |
| Codemod | A program that changes code automatically by fixed rules |
| Knowledge holder | The person who knows why the code works as it does |

## The bottleneck

At a startup, somebody asks for one small thing. At a bank, an overnight check turns red. In both places, nobody fully knows the old code.

### SwiftLaunch

Tuesday, 4:10 p.m., month 9. Sunita writes in the team channel: *"Can waitlists send an SMS when a spot opens? Three customers asked this week."*

It sounds easy. But waitlist messages are sent by `waitlist-notifier`, a two-year-old Node service. A freelance developer wrote it in SwiftLaunch's first month, and left long ago. Nobody on the team today has opened it for a year. It has these problems:

- it runs on Node 14, which stopped getting support (end of life) back in April 2023;
- it has no tests;
- it has its own home-made scheduler;
- it runs raw SQL against the `waitlist_entries` table;
- it has a `utils.js` file that is 1,100 lines long.

Amit opens Claude Code and types a request. *"Upgrade this to the current Node LTS, convert it to TypeScript and add SMS through the new provider."* (LTS means long-term support version.)

Twenty minutes later the agent has changed 37 files. The container builds and the service starts.

Pooja asks one question in the review: *"How do we know it still sends the same emails, to the same people, at the same times?"*

Nobody answers. Nobody knows what "the same" was.

That evening Vikram sends you a message:

> **Vikram:** We have a two-year-old service that nobody remembers. Amit's agent rewrote half of it in 20 minutes, and I have no idea if it still works. How do you do this at the bank, where everything is twenty years old?

### ApexBank

Quarter 2, week 6, 7:55 a.m. Arjun is principal engineer (a very senior engineer) for the core banking systems. He opens last night's reconciliation report from the user-acceptance test (UAT) environment, where changes are tested before real use.

ApexBank calculates monthly account fees twice:

- The COBOL end-of-day (EOD) batch on the mainframe calculates them for the ledger (the official accounts).
- The `ApexCore` service, on .NET Framework 4.8, calculates the same fees for online banking. So customers can see what they will be charged.

Every night a reconciliation job compares the two. Normally the difference is zero. The report is then one line long, and Arjun reads it before his first coffee is cold.

This morning the report is 39 pages long, and the first line is red. It shows **1,912 accounts, each wrong by exactly one cent.**

Arjun needs 40 minutes to find the cause:

- Two weeks earlier, Karan had asked an agent to "tidy up and modernise `ApexCore.Fees`". Karan was the first person in the Payments team to use agents.
- This was meant as a first step towards moving the code to modern .NET.
- The PR (pull request) changed 63 files.
- The code built.
- The 140 existing unit tests passed, but they covered only 11% of the project.
- Two reviewers approved it. One wrote "LGTM, nice clean-up" (LGTM means "looks good to me").

Inside the clean-up, the agent had "simplified" this:

```csharp
return Math.Round(fee * proration, 2, MidpointRounding.AwayFromZero);
```

into this:

```csharp
return Math.Round(fee * proration, 2);
```

In .NET, `Math.Round` on a `decimal` uses `MidpointRounding.ToEven` by default. This is also called banker's rounding: a number exactly in the middle goes to the even digit.

- Before the change, a fee of 6.125 rounded to 6.13.
- After the change, it rounded to 6.12.
- The COBOL batch uses the `ROUNDED` phrase, and it still rounded the middle away from zero, to 6.13.

So every account whose fee was exactly on a half-cent was now wrong by one cent.

Start on the left and follow both ways. One account goes in, and two different fees come out:

```mermaid
flowchart LR
  acct["Account data<br/>and fee schedules"] --> cobol["COBOL EOD batch<br/>ROUNDED: halves away from zero<br/>6.125 becomes 6.13"]
  acct --> net["ApexCore on .NET Framework 4.8<br/>Math.Round default: to even<br/>6.125 becomes 6.12"]
  cobol -->|"fees for the ledger"| rec{"Nightly reconciliation<br/>difference zero?"}
  net -->|"fees shown online"| rec
  rec -->|"yes"| ok["A normal night"]
  rec -->|"no"| alert["1,912 accounts<br/>each off by one cent"]
```

No customer was affected, because the reconciliation in UAT caught it. But the weekly steering meeting is where managers review the programme. There, Sandeep asks the obvious question: *"If we can't trust an agent with rounding, why are we paying for it?"*

Rekha adds a harder one: *"And how would we have known if that reconciliation job didn't exist?"*

Arjun's answer becomes the plan for this chapter:

> *"The agent didn't fail at rounding. We failed at legacy. We let it change code that had no tests to hold it. Nobody had mapped the module. The people who know why the code is strange were not there."*

Here are the systems that he is responsible for:

| Part | Size | Age | Tests | Who understands it |
|---|---|---|---|---|
| `ApexCore` .NET Framework 4.8 solution | 146 projects, about 2.1 million lines of C# | Oldest code about 20 years | About 11% line coverage, mostly the normal cases | Arjun, two senior engineers and some memories that are getting weak |
| WCF and ASMX services around it (older kinds of .NET web services) | 38 services | 12–18 years | Almost none | The integration team, partly |
| COBOL EOD batch | About 900 programs, 2,400 copybooks, 310 JCL jobs | Up to 30 years | "Run last night's data and compare the totals" | Two mainframe specialists, both a few years from retirement |
| SQL Server stored procedures (programs stored in the database) | About 1,700 | 5–20 years | None | The DBAs (database administrators), partly |

There is also a deadline. Within 18 months, the infrastructure team will shut down the Windows Server VMs (virtual machines) that run the oldest `ApexCore` services. Before then, the fee engine must move to modern .NET on Azure Container Apps. Not one cent may be wrong.

## How the agentic solution works

You follow one loop through several steps, from reading the code to sharing what people know. A **characterisation test** records what the code does today.

> [!IMPORTANT]
> Don't change old code before tests record how it behaves now. Without them, a mistake can pass in silence.

### Why legacy is where agents help most and fail most

Think of an agent on an old codebase as a brilliant temporary accountant on their first day.

- They remember everything they see.
- They can read every account book in the building by lunchtime.
- But nobody told them that account 7710 is where a former finance director put items that were not yet sorted out.
- Nobody told them that the March numbers are always corrected in April.

They will produce a beautiful report. It will be wrong, with great confidence, exactly where it matters.

| Where agents help most | Where agents fail most |
|---|---|
| **Fast reading.** An explorer subagent can read 200 files and summarise the chains of calls in minutes. | **Too much code.** 2.1 million lines of C# is about 20 million tokens (small pieces of text). A window of 1M tokens holds about a twentieth of it. |
| **Following every trail.** "Find every caller of `PostFee`, including through interfaces" is boring for humans and easy for agents. | **No feedback.** With 11% coverage, "the build passed" proves almost nothing. The agent cannot tell that it broke something. |
| **Writing the missing tests.** Characterisation tests are repetitive, and agents are good at exactly that. | **Knowledge only in people's heads.** "X9 products are student accounts from a bank we bought" is not written in any file. |
| **Documents nobody had time for.** Maps, word lists and notes on data flow. | **Old technologies.** WCF, ASMX, Web Forms, .NET Remoting and COBOL appear less in training data than modern tools. Agents tend to write in the modern style. |
| **Repeated changes.** The same change across 146 projects. | **Hidden connections.** A text search misses reflection (code found by name while running) and dependency injection set up in XML. It also misses stored procedures and settings that choose what runs. |
| **Patience with ugly code.** No complaints about a class of 4,000 lines. | **Any odd behaviour may be needed.** In legacy code, today's behaviour *is* the specification. Some system later in the chain depends on that odd rounding. |

> **Aha!** In new code (greenfield), an agent's mistakes are usually easy to notice: the build breaks or a test fails. In old code without tests, its mistakes are **silent**. Your first job on any legacy system is to make mistakes easy to notice again.

**In plain English:** an agent reads very fast, but it has no memory of your company. Old code rewards fast reading and punishes missing memory. So you can see the best and the worst in the same afternoon.

**A real-life worked example.** Look at Karan's `ApexCore.Fees` PR again, using the table above:

| Row of the table | What it meant in the PR |
|---|---|
| **Fast reading** | The agent read the whole fees project and made a tidy change to 63 files before lunch. |
| **No feedback** | 140 tests, 11% coverage, and not one test used a fee that lands on a half-cent. All passed. |
| **Knowledge only in heads** | Nobody had written down that the rounding call is there to agree with the COBOL `ROUNDED` phrase. |
| **Old technology, modern style** | Most modern examples show `Math.Round(x, 2)`. So the extra `MidpointRounding.AwayFromZero` looked unnecessary. |
| **Odd behaviour that is needed** | 1,912 accounts, each wrong by one cent. They were caught only because a reconciliation job happened to exist. |

Every strength made the change faster. Every weakness let it pass without anyone noticing.

> **Boundary check:** this table is about your repo and your organisation, not about the model. A stronger model makes the "old technologies" row smaller. It does nothing for "no feedback" or "knowledge only in people's heads". Only tests and written knowledge fix those. No model upgrade will write them for you unless you ask.

**Edge cases and exceptions:**

- **Old code with good tests.** Some money engines were written by careful teams and have excellent coverage. There the agent works almost as it does on new code. Prove that the tests can fail, then go straight to Step 3.
- **Young code that is already legacy.** `waitlist-notifier` is two years old. "Legacy" means no tests and nobody who remembers. It is not about the date it was written. Use the same loop.

> **Mini-challenge:** Arjun receives three suggestions:
>
> - (a) switch to a model that knows COBOL better;
> - (b) write characterisation tests for `ApexCore.Fees`, including half-cent cases;
> - (c) add a word-list entry for X9 products.
>
> Which row of the table does each one fix? Which would have *caught* Karan's rounding change?

<details><summary>Answer</summary>

- (a) helps only with "old technologies".
- (b) fixes "no feedback". It also turns "any odd behaviour may be needed" from a worry into a failing test.
- (c) fixes "knowledge only in people's heads" for one word.

Only (b) would have caught the change. The word list helps the agent to avoid the mistake. But only a test catches it when the agent makes it anyway.

</details>

### The legacy loop: comprehend, pin, change, verify

Every piece of legacy work at ApexBank now follows the same loop. ("Comprehend" means understand. "Pin" means record the behaviour in tests so it cannot change unnoticed.) It starts more slowly than "just ask the agent". It finishes much faster.

```mermaid
flowchart LR
  A["1 · Comprehend<br/>maps, call graphs, glossary"] --> B["2 · Verify the map<br/>knowledge holder and runtime evidence"]
  B --> C["3 · Pin behaviour<br/>characterisation tests"]
  C --> D["4 · Change one seam<br/>small, reversible PR"]
  D --> E["5 · Verify<br/>golden master and parallel run"]
  E -->|"next seam"| A
  E -.->|"mismatch"| C
```

Humans take part (human-in-the-loop, or HITL) at the points where a wrong answer would spread:

| Step | The agent does | A human decides | Why a human is needed here |
|---|---|---|---|
| **Comprehend** | Reads, follows calls, and drafts maps, call graphs (who calls what) and the word list (glossary) | The knowledge holder of the module checks every claim about business rules | The map is used by every later session. A wrong map spoils everything after it. |
| **Pin** | Suggests the list of test cases, builds seams, writes the tests | A human approves the list and the first golden master. They mark each odd behaviour as "keep" or "bug". | Only someone who knows the business can say if odd behaviour is a bug or a promise to customers. |
| **Change** | Edits one seam, only in allowed folders | A human reviews the PR. The change-advisory board (CAB) approves releases to production. | Regulated changes need a person who is responsible, and auditors check for one. |
| **Verify** | Runs the tests on both versions of .NET, compares outputs, summarises differences | A human approves the parallel-run results before the switch to the new system | Approval is a control. You cannot give it to the thing that is being controlled. |

**In plain English:** before you change old code, find out what it does. Write that down as tests. Change a small piece. Check that nothing else moved. Then do it again for the next piece.

**The everyday analogy:** repairing a protected old house. An expert examines it and makes a plan first. You photograph every room before the builders arrive. You repair one room at a time, and an inspector approves each room before the next one starts.

But a builder can tap a wall to find out if it holds up the roof. In code, a rounding call that something depends on looks exactly like one that is only style. Only a test shows the difference.

**A real-life worked example.** Karan's fee "tidy-up" was done again a month later, through the loop (times are illustrative):

| Step | What happened | Time |
|---|---|---|
| **Comprehend** | `/map-module ApexCore.Fees` makes a map. It gives the file and line of the rounding call and links it to the COBOL `ROUNDED` phrase. | Half a day |
| **Verify the map** | Arjun confirms the rounding claim. A mainframe specialist confirms that the batch rounds halves away from zero. | 45 minutes |
| **Pin** | A golden master with 432 rows, including fees that land on a half-cent, is approved | Two days |
| **Change** | The same tidy-up, now one small PR. The agent removes `MidpointRounding.AwayFromZero` again, and the tests fail within seconds. | An hour |
| **Verify** | With the rounding put back, the `net48` and `net10.0` outputs match, and the nightly reconciliation stays at zero | Overnight |

It was the same agent and the same mistake. The difference is where it was caught: by a failing test on a developer's desk, not by 1,912 accounts in UAT.

> **Boundary check:** the loop makes mistakes easy to notice. It does not make them impossible. It protects only the behaviour that your test cases cover. It is also slow to start, on purpose. For a one-line fix in a module that already has strong tests, run those tests and continue. The full loop is for code whose behaviour nobody has recorded.

**Edge cases and exceptions:**

- **The map becomes old during the loop.** Another team merges into the module between Comprehend and Change. Record the commit that each map was built from. Check the map again whenever the module has changed.
- **Verify fails against an approved golden master.** That is the dotted arrow back to Pin. Either your change altered behaviour (fix the change), or you found odd behaviour that nobody recorded (add a named test). Never approve the file again just to make tests pass, unless you also add an entry in the quirks register (the list of odd behaviours).
- **A production incident in code with no map.** It cannot wait a week. Make the smallest fix, with a human working beside the agent. Add one characterisation test for exactly the failing path. Plan the full map for later.

> **Mini-challenge:** Karan says: "Checking the map wastes Arjun's time. The characterisation tests will catch any wrong claim anyway." Is he right?

<details><summary>Answer</summary>

No.

- Characterisation tests only record behaviour that someone thought to include in the test cases.
- The test cases are built from the map.
- If the map misses X9 products, the tests have no X9 cases. Then the half-fee promise is never recorded.

Checking the map is how you find the branches that the tests must cover.

</details>

### Step 1: comprehension comes before any change

**In plain English:** before you change something, find out what it is. A comprehension pack is a written and checked explanation of one module. Then the agent and the next human both start from facts, not guesses.

**The everyday analogy:** a surgeon studies the scans before the first cut. Nobody operates only because "the appendix is usually on the right".

But a scan is a measurement, and an agent's map is an interpretation. It is more like a colleague's handwritten notes than an X-ray. That is why the next section is all about checking it.

The cheapest legacy bug is the one you never write, because you understood the code first. At ApexBank, no agent changes a module until a reviewed **comprehension pack** exists for that module. It has five parts:

1. **A code map.** It lists projects, entry points (WCF endpoints, ASMX methods, scheduled tasks) and the main classes. It shows how they are connected. That means `web.config`, the XML file of the dependency-injection container, and factories that use reflection.
2. **A call graph.** From each entry point down to the data, showing the methods that matter. Not every small getter method.
3. **Data-flow notes.** Which tables, stored procedures, files and queues the module reads and writes, and in what order.
4. **A glossary of business terms.** "EOD", "ADB" (average daily balance), "waiver threshold", "day-count convention", "X9 product". This is the most valuable document of all. Every later prompt needs it, and no code file contains it. For example, without it an agent may take "ADB" for the name of a database.
5. **Quirks and open questions.** Everything that looks odd, with its file and line, and the role of the person who may know.

The work happens in **plan mode**. This is Claude Code's read-only mode. In plan mode, Claude can read, search and suggest.

It cannot edit files or run commands that change anything. You turn it on with Shift+Tab in an interactive session, or with `--permission-mode plan` on the command line. For understanding old code, it is exactly right: only looking, no touching.

This is how Arjun ran the first "explain this module" session on `ApexCore.Fees`:

```mermaid
sequenceDiagram
  participant H as Arjun
  participant C as Claude Code in plan mode
  participant X as Explorer subagents
  participant R as Repo docs folder
  H->>C: /map-module ApexCore.Fees
  C->>X: Trace entry points and every caller
  C->>X: Find data access and stored procedures
  X-->>C: Cited summaries with file and line
  C->>H: Draft map plus 14 open questions
  H->>C: Answers 9, sends 5 to the mainframe team
  C->>R: Writes docs/maps/ApexCore.Fees.md
  H->>R: Reviews and merges the map PR
```

The `/map-module` skill and the explorer subagent are in the blueprint below. The explorers matter because each one reads hundreds of files in **its own** context window and returns a summary of one page. The main session stays small and focused.

**A real-life worked example.** This came back from that first session on `ApexCore.Fees` (the numbers are illustrative, except the 14 questions):

| Part of the map | What it found |
|---|---|
| **Entry points** | 6: three WCF operations, two public classes used by other projects, one scheduled task |
| **Callers** | 23. Of these, 4 were registered by type name in `config/container.xml`, where a text search for the class name finds nothing. |
| **Business rules** | 11 claims: 1 Confirmed, 7 Read, 3 Inferred (these labels are explained below) |
| **Open questions** | 14. Arjun answered 9, and 5 went to the mainframe team |

Two of the three Inferred claims were wrong. One said that dormant (inactive) accounts paid a smaller fee. In fact, the code returns zero for status `D` before it even looks at the fee. That is exactly why Inferred claims are listed at the end, so the reviewer checks them first.

> **Boundary check:** a comprehension pack describes the code at one commit. It cannot see:
>
> - data that changes behaviour (such as a handler name stored in a table);
> - settings that are different in each environment;
> - callers in other repos.
>
> Plan about a day of agent time and an hour of expert time for each module. Skip modules that you will delete within three months.

**Edge cases and exceptions:**

- **A module too big for one session.** Split the work by entry point. Give each explorer one entry point, and join the summaries. Do not ask one session to "map everything".
- **Branches turned on by data.** A feature flag (an on/off setting) in a database table can make a branch active in one region and inactive in another. Mark it "depends on data", name the table, and ask for a query against UAT.

#### How to verify an agent-generated map

The most dangerous thing an agent produces on old code is a map that reads well, looks good and is 90% right. People trust it *because* it looks good. So every map at ApexBank goes through five checks:

| Check | What it means | What it catches |
|---|---|---|
| **Citations** | Every claim has a `file:line` reference. A claim without one is a guess and is deleted. | Methods that were made up, names remembered wrongly |
| **Confidence labels** | Each claim is marked **Confirmed** (proved by a test or by evidence from the running system), **Read** (seen in code) or **Inferred** (reasoned, not seen). | Guesses that look like facts |
| **Knowledge-holder review** | Arjun reads 100% of the business-rule claims and checks a sample of the claims about structure. | Missing knowledge that only people have |
| **Runtime evidence** | Application Insights data, IIS logs (web server logs) or SQL Server traces show what really runs. The map from the code must agree with this. | "Dead" code that is called by reflection, and "live" code that nobody calls |
| **Prove it** | For any important claim, ask the agent to write a tiny test that shows it. If the test fails, the map was wrong. | Claims about behaviour that sound true but are false |

One more method works surprisingly well: a **hostile second reading** (an adversarial pass). Start a new session with no shared context. Give it the map and the code. Ask: *"Find the three claims in this map most likely to be wrong, and show evidence."* The second reader does not share the first reader's assumptions. So it finds what the first one missed.

> **Watch out!** "This class has no callers, it is dead code" is the most dangerous sentence an agent says about old .NET. A text search will not find:
>
> - `Type.GetType(configValue)` in a factory;
> - a type name in an XML file;
> - a stored procedure that a report server calls.
>
> Never delete code because of a reading of the code alone. Require runtime evidence that covers at least one full business cycle (month-end, quarter-end). For year-end code, require longer.

> **Try this yourself:** choose a module that you think you know well. In plan mode, ask Claude: *"Explain this module to a new joiner. Give a file and line citation for every claim, and label each claim Confirmed, Read or Inferred."* Then check the Inferred claims yourself. Count how many are wrong. That number is why the labels exist.

> **Mini-challenge:** a map contains this claim: *"`LegacyStatementExporter` has no callers. Label: Read. Evidence: a search for the class name returned zero results."* Which of the five checks fails first, and what label should the claim have?

<details><summary>Answer</summary>

The citation check fails first. "Zero search results" is not a `file:line`. It only means that no evidence was found. A text search cannot see `Type.GetType`, or a type name in `config/container.xml`.

The honest label is **Inferred**. Before anyone deletes the class, it needs runtime evidence across a full business cycle.

</details>

#### The glossary is the most valuable artefact

The comprehension sessions kept finding the same thing: people could read the code, but they did not know the **words**. Here is part of the glossary from the first three weeks:

| Term | Meaning | Where it appears | Source |
|---|---|---|---|
| **EOD** | End of day: the nightly period when interest and fees are recorded | COBOL job names, `ApexCore.Batch` | Read, confirmed by the mainframe team |
| **ADB** | Average daily balance over the statement period | `Account.AverageDailyBalance` | Read |
| **Waiver threshold** | If ADB is at or above this amount, there is no monthly fee | Fee schedule table | Read, confirmed by a test |
| **X9 product** | Student accounts moved from a bank that ApexBank bought. The purchase contract promised half fees for as long as the account exists. | `FeeCalculator`, product codes starting `X9` | **Only one mainframe specialist knew this.** Now it is written down. |
| **Day-count convention** | Whether daily interest divides by 360 or 365. It depends on the product. | COBOL working storage, `InterestCalculator` | Read in both, confirmed by the mainframe team |

The glossary is in `docs/glossary.md`. `CLAUDE.md` imports it with `@docs/glossary.md`, so every session starts with these words.

When Karan's agent cleaned up `FeeCalculator`, it did not know that the strange rounding keeps two systems in agreement. With the glossary and a path-scoped rule (a rule for certain folders), it would have known.

### Step 2: characterisation tests before any change

A **characterisation test** records what the code does *today*, not what it *should* do. Michael Feathers gave the idea its name in his book *Working Effectively with Legacy Code*.

A very similar idea is the **golden master** (also called approval testing):

1. Run the code on a large, fixed set of inputs.
2. Save all the outputs to an "approved" file.
3. Fail any later run whose outputs are different.

> **Karan:** "So I write a test that protects a bug?"
>
> **Arjun:** "For now, yes. Another system may already calculate with that bug. First we move the house. Then we repair it."

A characterisation test turns "did anything change?" from an opinion into a clear pass or fail. And it gives the agent the one thing that old code did not have: **a check that can say no.**

**The everyday analogy:** before a moving company packs your house, they photograph every room and note every scratch on the furniture. The scratches are not good. The point is that nobody can argue later about what changed during the move.

But a photo shows everything in the room. A characterisation test records only the inputs that you chose. The rest is not protected at all.

```mermaid
flowchart TB
  M["Input matrix<br/>boundaries, midpoints, dates"] --> L["Legacy code<br/>unchanged"]
  L --> O["Outputs written<br/>as plain text"]
  O --> Q{"Approved file<br/>exists?"}
  Q -->|"no"| R["Write a received file<br/>a human reviews and approves"]
  Q -->|"yes"| C{"Same as<br/>approved?"}
  C -->|"yes"| P["Pass"]
  C -->|"no"| F["Fail and show the diff"]
```

**What the agent does well here:**
- Lists every branch in a method, and the inputs that reach each one.
- Builds a set of test inputs (an input matrix) that tries the edge values. These are zero, negative, exactly on a limit, and one cent above and below. They also include values that land on a half-cent, month-end dates and 29 February.
- Writes the repetitive test code and the code that writes the outputs as text.
- Suggests **seams**: places where you can replace a part in a test without changing behaviour.

**What humans decide:**
- Whether the inputs cover the cases that matter to the business. The agent does not know that X9 accounts exist unless the glossary told it.
- Whether to approve the first golden master. Approval means: "this is what the system does today, and we accept it as the starting point."
- What to do with each odd behaviour that the tests show.

#### Seams in .NET Framework code

Old .NET code often uses the things it depends on directly, in the middle of business logic. Examples are `DateTime.Now`, `HttpContext.Current`, `ConfigurationManager.AppSettings`, static singletons (one shared object) and `new SqlConnection(...)`. For example, a fee that uses `DateTime.Now` gives another result tomorrow, and the test fails although nobody changed the code. You cannot test that without a seam. The usual safe methods are:

- **Add a constructor parameter.** Add a second constructor that accepts the dependency (an `IClock`, an `IFeeScheduleRepository`). The old constructor calls it with the real version. Existing callers do not change.
- **Extract and override.** Move the difficult call into a `protected virtual` method. A test subclass then replaces that method.
- **Wrap the static.** Put a thin interface around `ConfigurationManager` or `HttpContext`, and pass it in.

ApexBank's rule: **seam changes are separate, very small commits. A human reviews them before any test depends on them.** If a seam changed behaviour by accident, the new tests would record the wrong behaviour as correct.

#### Where the inputs come from

| Source | Good for | Rule at ApexBank |
|---|---|---|
| **A hand-built list of edge cases** | Limits, middle values in rounding, dates, empty values (nulls) | The agent suggests it, a human approves it |
| **Made-up (synthetic) data that looks like production** | Realistic mixes of products and statuses | Built from the glossary and database structure, never copied from production |
| **Masked extracts** (real data with personal details hidden) | Strange cases that happen in real life | Only through the bank's existing masking process, never pasted into a prompt |
| **Recorded traffic in a test environment** | Request and response pairs for services | Recorded in UAT, and checked for personal data before it becomes test data |

> **Watch out!** Characterisation tests that cannot fail are worse than no tests, because they make you feel safe when you are not. Before you trust new tests, prove that they can catch a change. You can use a mutation-testing tool (it makes small changes to code to see if tests notice), such as Stryker.NET. First check that it supports your project type, including .NET Framework. Or, on a temporary branch, change one constant by hand and check that the tests fail.

#### The quirks register

Every odd behaviour (quirk) that the tests show goes into a register, with one of three labels:

- **Keep.** It is intended, or something depends on it. Record it with a named test, such as `X9_products_pay_half_fee`, and add it to the glossary.
- **Bug, fix later.** It is wrong, but fixing it is a business change. Record it now, and create a separate, labelled change with business approval. **Never fix bugs during a refactoring (tidying code) or a migration.**
- **Unknown.** Ask the knowledge holder. Record it in a test in the meantime.

> **Aha!** In legacy work, "the test passes" means "the behaviour did not change". It does not mean "the behaviour is right". That is exactly what you want while you are moving code. Fixing behaviour is a separate, careful decision with its own owner. For example, the agent moves the fee code and also repairs one strange fee. Now the outputs differ, and nobody can say which of the two did it.

#### A worked example: six rows of the fees golden master

The tests in the blueprint run 432 combinations through `MonthlyMaintenanceFee`. They use the date 29 February 2024 and a waiver threshold of 1,500.00. Here are six of the rows, worked out by hand from the code:

| Product | Status | Average daily balance | Base fee | Opened | Today's output | Why |
|---|---|---|---|---|---|---|
| CHK1 | A | 1,499.99 | 12.25 | Years ago | 12.25 | One cent under the limit: full fee |
| CHK1 | A | 1,500.00 | 12.25 | Years ago | 0.00 | The check is `>=`, so exactly at the limit there is no fee |
| X9ST | A | 1,499.99 | 12.25 | Years ago | 6.13 | Half of 12.25 is 6.125, rounded away from zero |
| X9ST | D | 0 | 12.25 | Years ago | 0.00 | A dormant account returns zero before anything else runs |
| SAV2 | A | 0 | 12.00 | 15 February | 6.21 | 15 of 29 days: 12.00 × 15 ÷ 29 = 6.2069 |
| CHK1 | A | 0 | 0.05 | 29 February | 0.00 | 0.05 × 1 ÷ 29 is about 0.0017: the fee rounds to nothing |

The last row is odd behaviour that needs a decision. On the first day of an account, a fee can round to zero. Is that intended, or a bug? It goes in the register as **Unknown** until the product owner for fees answers.

> **Boundary check:** a golden master proves "the same as before". It never proves "correct". It is only as good as its inputs. Random inputs almost never land on a half-cent, so the list includes those values on purpose. It also records bugs. So every approval is a business statement, not just a routine step.

**Edge cases and exceptions:**

- **Output that changes on every run.** Timestamps, GUIDs (random IDs), the order of items in a `Dictionary` and `DateTime.Now` make a golden master fail every time. Pass in a fixed clock, sort collections and remove generated IDs before you compare.
- **Language settings and line endings.** A machine set to a European culture (language and region format) writes "6,13". Windows uses `\r\n` for a new line and Linux uses `\n`. Format with `CultureInfo.InvariantCulture` and make line endings the same, as the example test does.

> **Mini-challenge:** Karan's "simplified" rounding call is tested against this golden master of 432 rows. How many rows fail, and why so few?

<details><summary>Answer</summary>

Four rows fail. Only one kind of row lands exactly on a half-cent: X9, active, customer (not staff), below the limit, opened before the month started.

- 12.25 halved is 6.125. Two balances qualify, so that is two rows.
- 0.05 halved is 0.025. Two balances qualify, so that is two more rows.

Banker's rounding gives 6.12 and 0.02, where the batch gives 6.13 and 0.03. Every other row is either not a middle value, or is set to zero first.

That is why the inputs include half-cent values on purpose. Random data would almost never find them.

</details>

### Step 3: strangler-fig modernisation, from .NET Framework 4.8 to modern .NET

The **strangler fig** is a climbing plant. It grows around a tree until it can stand on its own. The software pattern uses the same idea:

- build the new system around the edges of the old one;
- move traffic to it one piece at a time;
- let the old system get smaller until you can turn it off.

You never rewrite everything and switch all at once. If you do not know this pattern yet, the [Services chapter on breaking the monolith](#services-breaking-monolith) explains it step by step. (A monolith is one big application.)

Agents make the strangler fig *faster*, but they do not change its most important rule: **one seam at a time, and you can undo every step.**

> **Sandeep:** "Can't we build the new one and switch everything in one weekend?"
>
> **Arjun:** "Then on Monday everything is new, and one cent is wrong. Where do we look? I'd rather put a switch in front, and send a little traffic to one small piece. If the answers don't match, we switch back."

> 🔗 **Deep dive:** the pattern itself, its limits and other choices for code that you cannot intercept are in [Design Patterns · Strangler fig](#dp-strangler-acl/h-pattern-strangler-fig). There is also the comparison table [strangler fig vs branch by abstraction vs anti-corruption layer](#dp-cheatsheet/h-strangler-fig-vs-branch-by-abstraction-vs-anti-corruption-layer). Here we only cover what agents change about it.

**Which version of .NET should you move to?** Choose the current long-term support (LTS) release. At the time of writing, that is .NET 10. .NET 8 was the LTS that many teams moved to first.

Its support ended in November 2026. Always check Microsoft's .NET support policy page before you choose a version for a large programme.

For each seam, Arjun's team does the same seven steps:

1. **Change the project file to the SDK style, still targeting `net48`.** Old `.csproj` files list every source file by hand. SDK-style files are short and modern. Behaviour does not change at all, and the change is easy to review. Agents are very good at this step.
2. **Record behaviour on `net48`** with the characterisation tests from Step 2.
3. **Build the library for both versions** (multi-target) with `<TargetFrameworks>net48;net10.0</TargetFrameworks>`. For libraries that older users share, use `netstandard2.0`. Where modern .NET lacks an API, put it behind an adapter (a small wrapper) or an `#if NET48` block. List each one in a migration-notes file.
4. **Run the same golden master on both versions.** This is **differential testing**: the old version gives the right answer, and the new one is compared with it. If the `net10.0` output differs from the `net48` output by even one character, you have found a change in behaviour before it reached production.
5. **Run the new path** as an ASP.NET Core service on Azure Container Apps. Put it behind a facade (a single front door) that can send one operation at a time to it. At ApexBank the facade is Azure API Management, which is already in front of the core services. A YARP reverse proxy in front of IIS is another common choice.
6. **Shadow run, then parallel run.** A shadow run sends a copy of real traffic to the new system and ignores its answer for customers. For read-only operations, APIM's `send-one-way-request` policy can send a copy of each request to a comparator without waiting. The comparator calls the new service and records any difference. Never shadow operations that write money.
7. **Move traffic by percentage, keep the old path running for a while, then remove it.** To go back (rollback), you change the routing. You do not deploy again.

> **Why API Management as the facade, and not YARP?** The new fee quote starts with 10% of the traffic, and the way back must be a routing change. Both tools can do that. API Management already stands in front of the core services, so nobody has to build, run and patch another proxy. **I'd change when** no gateway exists yet and one small web app moves page by page. YARP is lighter there. [Duel in detail](#why-apim/h-api-management-or-our-own-gateway-with-yarp)

```mermaid
flowchart LR
  U["Online banking<br/>and branch apps"] --> G["Azure API Management<br/>facade and routing"]
  subgraph Old["Legacy, shrinking"]
    W["ApexCore on IIS<br/>Windows VMs, net48"]
  end
  subgraph New["Modern, growing"]
    N["Fee quote service<br/>Container Apps, .NET 10"]
  end
  G -->|"most operations"| W
  G -->|"fee quotes, 10 percent"| N
  W --> S["Azure SQL Managed Instance<br/>shared during transition"]
  N --> S
  G -.->|"shadow copy"| CMP["Comparator<br/>logs differences"]
  CMP --> AI["Application Insights"]
```

**Choosing the first seam.** Arjun compared possible seams on four points. He chose the one with high value, low risk and easy comparison:

| Candidate | Writes money? | Coupling (links to other parts) | Easy to compare? | Verdict |
|---|---|---|---|---|
| Fee **quote** (what will I be charged?) | No | Low: reads fee tables and account data | Yes: same inputs, same number | **First** |
| Fee **posting** (charge the account) | Yes | High: ledger, EOD batch | Only through reconciliation | Later, after quotes are proven |
| Statement rendering (making statement documents) | No | Medium: templates, fonts, PDFs | Hard: you must compare how pages look | Later |
| Interest accrual (adding up interest) | Yes | Very high: the COBOL batch owns it | Only through parallel runs | Not in this programme |

**Microsoft's own tools help too.** For ASP.NET apps there are the System.Web adapters, for moving step by step. CoreWCF is a community-supported project for running WCF-style services on modern .NET. Microsoft's upgrade tools have been changing quickly (the .NET Upgrade Assistant and the tools that replace it).

Check the current Microsoft Learn porting guidance before you choose. Agents work well with these tools: the tool does the automatic conversion, and the agent handles the remaining build errors and unusual cases.

> **Enterprise tip:** a difference between the `net48` and `net10.0` outputs is useful, not a failure. Each one is a change in behaviour that a test found before a customer did. Common causes are:
>
> - text formatting and reading that depends on language settings;
> - formatting of floating-point numbers;
> - default text encodings;
> - APIs whose default values changed between versions.

**A real-life worked example.** This is how the fee-quote seam moved (times and percentages are illustrative):

| Phase | Routing in APIM | What happened |
|---|---|---|
| **Shadow, two weeks** | 100% to IIS, and a copy of every quote to the comparator | 37 differences on the first day, all with one cause. The IIS app pool used a US culture and the container used the invariant (neutral) culture, so a date in the response text looked different. The team fixed it by setting the invariant format on both sides. Then there were zero differences for the next 12 days. |
| **1%, one week** | 1% of accounts to Container Apps | Delay and error rate stayed in the same range as the old path |
| **10%, two weeks** | 10% of accounts | Still no differences in the shadow log |
| **50%, then 100%** | Half, then all | IIS stayed running for a month, then was turned off |

At any point, going back needed one change to an APIM policy, done in minutes. Nobody had to deploy anything again.

> **Boundary check:** a strangler fig needs a place where you can intercept calls. Fee quotes have one: the APIM facade. Logic that 40 other classes call directly inside the same program has none. There you first need "branch by abstraction" (put an interface in the code, then swap what is behind it). Also, running two systems costs money and attention for months. If you cannot pay for both, you cannot do this safely.

**Edge cases and exceptions:**

- **You cannot shadow writes.** A copy of a fee posting would charge the customer twice. For writes, use a parallel run that calculates but does not save, then compare. Or switch one account at a time, with the old path as a backup.
- **One customer, two versions.** If APIM chooses the path at random for each request, a customer who refreshes can see old and new answers in turn. Route by a key that does not change, such as a hash of the account number. Then each account always sees one version.
- **Differences inside the container.** Linux base images differ from Windows in time-zone IDs, fonts and language settings. Some images run .NET in globalisation-invariant mode (no language-specific rules). Fix the base image version, and include time-zone and culture cases in the golden master.

> **Mini-challenge:** during the 10% phase, a customer phones: "I refreshed the fee preview and it said 6.13, then 6.12, then 6.13." The rounding bug is one problem. What else is wrong with the routing?

<details><summary>Answer</summary>

It routes each request separately, not each account. So one customer moves back and forth between the two versions.

Route by a fixed account key. Then any difference stays the same for that customer, is limited, and can be traced to one path.

</details>

### Step 4: COBOL batch, where agents explain and humans change

ApexBank's mainframe never talks to an agent. The mainframe team already exports the COBOL source, copybooks and JCL into a read-only copy (a mirror repo) in Azure Repos. Claude reads that copy.

Compiling, test jobs and production changes stay on the mainframe, with the team's existing tools and change process. This chapter makes no claims about mainframe tools, and your agents should not either.

**In plain English:** the agent reads a copy of the mainframe code and explains it to people. It never changes the real system. The mainframe has its own experts, tools and change process. Also, it is easy to get COBOL's maths slightly wrong.

**The everyday analogy:** an interpreter in a court. They translate every word of a witness faithfully, and they are very useful. But they never answer for the witness. They never change the statement into what they think the witness meant.

But an interpreter can ask the witness to repeat a word. An agent cannot ask the compiler which options were used to build the program. It can only say "I can't see this". That is why the rule file makes it list what it cannot see.

This is the line between explaining and changing:

```mermaid
flowchart LR
  subgraph mf["Mainframe, changed only by the mainframe team"]
    src["COBOL source,<br/>copybooks and JCL"]
    jobs["Compiles, test jobs<br/>and production changes"]
  end
  mirror["Read-only mirror repo<br/>in Azure Repos"]
  agent["Claude Code<br/>reads, never runs anything there"]
  out["Explanations, copybook tables,<br/>job-stream maps, impact analysis,<br/>synthetic record specs"]
  team["Mainframe team<br/>reviews and decides"]
  src -->|"exported"| mirror
  mirror --> agent
  agent --> out
  out --> team
  team -->|"their own tools and change process"| jobs
```

Some words that you will see in every session:

- **COBOL program:** the business logic, organised into named paragraphs that call each other with `PERFORM`.
- **Copybook:** a shared layout of a record with fixed widths, used by many programs. It is like a C# class definition for one record in a file.
- **JCL (Job Control Language):** the script that runs programs as job steps and connects their input and output files (called datasets).
- **`PIC` clause:** the "picture" of a field: its type, its length and where the decimal point is. `PIC S9(11)V99` is a number with a sign, 11 digits before the decimal point and 2 after. The point is implied (not stored).
- **`COMP-3`:** packed decimal. It stores two digits in each byte, with the sign in the last half-byte. It is small and exact, but you cannot read it if you open the file as text.

#### What agents do well with COBOL

- **Explain a program paragraph by paragraph.** They follow the `PERFORM` chains and say what each paragraph is for.
- **Turn copybooks into readable tables:** field, type, length, decimals and meaning. They include every `REDEFINES` and every 88-level condition name (a named value for a field).
- **Read JCL** and draw the flow of the job. Show which programs run in which steps and which datasets move between them. Also show where an error code stops the job.
- **Build a data dictionary and glossary**, and keep it in agreement with the .NET side.
- **Find what a change would affect** (impact analysis): "Which programs read `AAR-RATE-BPS`, and which write it?"
- **Draft made-up test records** that match a copybook layout, as a readable description. The mainframe team then turns them into real test datasets with their own tools.

Here is an invented copybook and paragraph from the interest job:

```plaintext
       01  ACCT-ACCRUAL-REC.
           05  AAR-ACCT-NO          PIC X(12).
           05  AAR-PRODUCT-CODE     PIC X(4).
           05  AAR-BALANCE          PIC S9(11)V99   COMP-3.
           05  AAR-RATE-BPS         PIC S9(5)       COMP-3.
           05  AAR-DAILY-ACCRUAL    PIC S9(9)V9(6)  COMP-3.
           05  AAR-STATUS           PIC X.
               88  AAR-ACTIVE       VALUE 'A'.
               88  AAR-DORMANT      VALUE 'D'.

       2100-CALC-ACCRUAL.
           IF AAR-DORMANT
              MOVE ZERO TO AAR-DAILY-ACCRUAL
           ELSE
              COMPUTE AAR-DAILY-ACCRUAL ROUNDED =
                  AAR-BALANCE * AAR-RATE-BPS / 10000 / WS-DAYS-IN-YEAR
           END-IF.
```

A good explanation of this paragraph does not only translate it. It also says what it **cannot** see. For example:

*"`WS-DAYS-IN-YEAR` is set somewhere else. It may be 360 or 365, depending on the product (a day-count convention). The precision of the middle steps of the calculation depends on the compiler's rules and options, which are not in this repo. `ROUNDED` applies only to the final stored value. Ask the mainframe team to confirm both."*

That is the behaviour you want. The COBOL rule file in the blueprint asks for it directly.

**A real-life worked example.** Take one record through `2100-CALC-ACCRUAL`:

- a balance of 10,000.00;
- a rate of 250 basis points (one basis point is one hundredth of 1%);
- an active account.

The program calculates 10,000.00 × 250 ÷ 10,000 ÷ days in the year. It stores the result in a field with six decimal places. Here is the result for one day, with three different translations:

| Translation choice | Daily accrual |
|---|---|
| The batch: 365 days, `ROUNDED` at the final store | 0.684932 |
| A translation that forgot `ROUNDED` (COBOL then cuts off the extra digits) | 0.684931 |
| A translation that assumed a year of 360 days | 0.694444 |

- The missing `ROUNDED` costs one millionth a day.
- The wrong number of days costs nearly one hundredth a day.
- That is about 0.29 a month on this one account.
- Across 100,000 such accounts (an illustrative set), it is about 28,500 a month.

The biggest error came from a value set in **another program**. A good explanation points out exactly that.

#### Why rewriting COBOL with an agent is risky

It is tempting to say: "the agent explained it perfectly, so let it translate it to C#." Here is why ApexBank does not do that.

1. **Decimal maths works differently.** COBOL does exact decimal arithmetic with a fixed number of places. Each field's precision comes from its `PIC` clause. The precision of the middle steps follows the compiler's rules. Extra digits are cut off unless `ROUNDED` is used. On common compilers, `ROUNDED` by default rounds a half away from zero (check your compiler's documentation and options). A C# translation must copy every cut and every rounding point exactly. `double` would be a disaster. Even `decimal` needs the number of places and the rounding set at the same steps.
2. **Character codes and sort order.** Mainframe data usually uses EBCDIC, not ASCII (two different ways to store characters). They sort differently. In EBCDIC, letters come before digits, and lower case comes before upper case. In ASCII, both are the other way round. A sort step on mixed account keys gives a different order. Then every subtotal for each group in the report changes.
3. **Behaviour outside the program.** Compiler options, JCL settings, dataset definitions, restart and checkpoint logic, and condition codes that skip later steps. The source file is not the whole program.
4. **Other systems depend on the output.** Dozens of systems expect files with exact fixed widths at exact times in the batch window.
5. **No way to prove it without parallel runs.** To prove that old and new are equal, you must run both side by side over many business cycles. That means month-end, quarter-end, year-end, leap years and holidays, comparing record by record.
6. **The experts limit the speed.** One of two people must review every translated line. Their time is the rarest thing in the building.

Arjun's rule is short: ***"Agents explain COBOL. Humans change COBOL. A rewrite is a programme, not a prompt."*** (A programme here means a large, funded project.)

Suppose ApexBank one day moves the batch to another platform. That will be a separate, funded programme with months of parallel runs. Translations written by an agent would be drafts for experts to review, and only parallel runs would prove them.

> **Production war story:** this is a general pattern reported across the industry, not one bank's incident. A team translated a batch step that sorts and reports into a modern language. Every unit test passed. On the first parallel run, the subtotals did not match. The new code sorted keys in ASCII order, but the old code sorted in EBCDIC order. Nobody had thought to test the *order* of records, only their values.

> **Boundary check:** "agents explain" does not mean "agents are right". Explanations are drafts, with the same Read and Inferred labels as maps, and the mainframe team confirms them. The rule also works only while the experts are still here. So it is a reason to start saving their knowledge now, not a reason to wait.

**Edge cases and exceptions:**

- **`REDEFINES`.** The same bytes can have two layouts. A type field elsewhere in the record decides which one. Ask the agent to name that field. If an explanation does not name it, treat it as Inferred.
- **`OCCURS DEPENDING ON`.** Records with a variable length. In made-up test records, the count field and the real number of entries must agree. If not, the job crashes (abends) before it tests anything.
- **Signs in packed decimals.** `COMP-3` stores the sign in the last half-byte. Positive, negative and unsigned values use different sign codes. Before you write a comparison script, agree with the mainframe team how signs will look after their process converts the output to text.

> **Mini-challenge:** an agent's "draft for expert review" translates `2100-CALC-ACCRUAL` as `Math.Round(balance * rateBps / 10000m / 365m, 6)`. Name two things that a mainframe specialist should question.

<details><summary>Answer</summary>

- **The fixed `365m`.** `WS-DAYS-IN-YEAR` is set elsewhere and may be 360 for some products.
- **The rounding.** `Math.Round` on a `decimal` uses banker's rounding by default. On common compilers, `ROUNDED` rounds halves away from zero. And at six decimal places, exact middle values do happen.

</details>

#### Test data for the batch

For batch programs, characterisation tests work on whole **jobs**. The mainframe team runs a job on a fixed input dataset. They keep the output dataset and its control totals (check sums) as the approved result. Agents help in three places:

- drafting records with edge values as a readable description, which the team converts with their own tools;
- writing scripts that compare the output, after the team's process has turned it into text;
- writing down what each test dataset covers.

Real customer data never goes into a prompt.

### Step 5: context limits in huge repos

**In plain English:** a model can only pay attention to what is in front of it. And you pay for everything in front of it at every turn (every request and reply). In a huge repo, the skill is to choose the small set of files and notes that matter for this task.

All the Claude 5 family models have a context window of 1M tokens. That sounds big enough to take in a whole old repo. It is not, for three reasons:

- **It does not fit.** `ApexCore` is about 2.1 million lines. At about 10 tokens a line, that is about 20 million tokens. The window holds about 5% of it.
- **It costs money at every turn.** The context is sent again with each request.
  - A session with 600K tokens of context and 30 turns sends 18 million input tokens.
  - Sonnet 5.5's list price is $2 per million input tokens, so that is about **$36 of input** for one session.
  - On Opus 5.5 at $4, it is about $72.
  - A carefully chosen context of 60K tokens over the same 30 turns costs about **$3.60**.
  - (List price, Dec 2026 — check current pricing. Foundry bills in Claude Consumption Units. Prompt caching, which reuses repeated context, lowers the cost a lot. Check current caching prices and support on your platform.)
- **More is not better.** If the 40 files that matter are hidden under 4,000 files that do not, the model's job gets harder, not easier.

> **Karan:** "I'd rather load too much than miss the one file that matters."
>
> **Seema:** "Then you pay for all of it again with every question."
>
> **Arjun:** "And the one file is still hard to find. Start with the index."

> **Aha!** A bigger context window is a bigger desk, not a better filing system. You still have to decide what goes on the desk.

These are the tools that Arjun's team uses to choose what goes in:

| Method | What it does | ApexCore example |
|---|---|---|
| **Explorer subagents** | Each one reads a lot in its own context and returns a short summary with file references. The main session sees only the summary. | `legacy-explorer` finds the callers of `FeeCalculator` across 146 projects and returns one page. |
| **Path-scoped rules** | Files in `.claude/rules/` with `paths:` frontmatter (settings at the top) load only when Claude works on matching files. | `fees.md` loads only for `src/ApexCore.Fees/**`. |
| **Nested `CLAUDE.md` files** | A `CLAUDE.md` in a subfolder loads when Claude reads files in that folder, not at the start. | `src/ApexCore.Batch/CLAUDE.md` explains EOD scheduling. |
| **`claudeMdExcludes`** | A setting that skips `CLAUDE.md` files that match patterns. It is useful when other teams' memory files would load. Check the settings docs for the exact format. | Skips the instruction files in copied third-party folders. |
| **An index** | A file with one line per project: what it does, its entry points, its owner and a link to its map. | `docs/agent-index.md`, about 150 lines for 146 projects. |
| **Deny rules on noise** | `permissions.deny` with `Read(...)` rules stops Claude from reading generated or copied-in files. | `*.Designer.cs`, `Service References`, `packages/`, `bin/`, `obj/`. |
| **Sparse checkout, and start in a subfolder** | `git sparse-checkout` gives a session only the folders that it needs. | A migration session sees one project and its tests. |
| **New sessions** | One task per session. `/compact` (summarise) when a session grows. `/clear` between tasks. | Each batch-migration run starts a new session per project. |
| **Search over documents** | Wikis, ADRs (notes on design decisions) and runbooks come through an MCP server over Azure AI Search. They are loaded only when needed. | See [Chapter 4](#agentic-context) and [RAG with Azure AI Search](#azure-rag-search). |

> **Watch out!** Deny rules on the `Read` tool do not stop a shell command such as `type` or `cat` from reading the same file. If a file must never be read (secrets, customer data), also use the sandbox's `sandbox.filesystem.denyRead` setting. And keep such files out of the repo in the first place.

> **Boundary check:** choosing context is work, and it goes out of date. If nobody updates the index, it sends sessions to the wrong project with full confidence. For example, the statement code moved to another project in spring, and the index still names the old one. Prompt caching changes the cost of a big context, not its quality. A cached pile of 4,000 useless files is cheaper, but it is still a pile.

**Edge cases and exceptions:**

- **The answer is in another repo.** Stored procedures, report definitions and the COBOL mirror are stored elsewhere. Give explorers read access to those repos. If not, the map will say "no callers" when the callers are in the next repo.
- **`/compact` removes a detail that you needed.** Compaction summarises. Before you compact a long session, ask the agent to write its findings to a file in `docs/maps/`. Then nothing important exists only in the conversation.

### Step 6: migration programmes with agents

Some legacy work is one change made hundreds of times. Examples:

- changing 146 project files to SDK style;
- replacing `ConfigurationManager.AppSettings` lookups with an options interface;
- replacing a logging library;
- upgrading a serialiser (the code that turns objects into text or bytes).

In the Java and JavaScript worlds, the tool for this is called a **codemod**: a program that rewrites code by fixed rules.

**In plain English:** when the same change must be made hundreds of times, write a program to make it. Let the agent handle only the difficult cases that are left. Let a script (not the agent) decide whether each batch passed.

**The everyday analogy:** the stop cord above a car assembly line. Any worker who sees a fault pulls it, and the whole line stops. The fix goes into the process, so the next thousand cars do not have the same fault.

A car line stops for a few minutes. A batch run stays stopped until a human looks, and that is the point. A run with nobody watching that "continues after a failure" is how one bad prompt becomes 100 bad PRs.

The skill is knowing which parts can be automatic and which need judgement:

1. **Fixed rules first.** If a change can be written as a rule, use a deterministic tool (one that always does the same thing). Examples are a Roslyn analyzer with a code fix, `dotnet format`, or OpenRewrite recipes for the Java systems. Even better, **ask the agent to write the codemod.** You review the codemod once, and then it runs the same way 146 times. That is much easier to trust than 146 separate agent sessions.
2. **The agent handles the cases that need judgement.** The 10–20% of places that do not fit the rule go to an agent, one project at a time.
3. **Small batches, leaf projects first.** A leaf project is one that nothing else depends on. Use one project per PR. Then a mistake cannot spread. For example, if a small report project breaks, only that project waits.
4. **Checks outside the agent (gates).** A script, not the agent, decides whether a batch passed. Did it change only what it should? Is the change small enough? Are the golden files unchanged? Do both versions build? Do the characterisation tests pass on both? Does the whole solution still build?
5. **Stop at the first failure.** A failing batch stops the whole run. A human looks at it. The fix goes into the prompt, the rules or the codemod. So the next 100 projects benefit, not just this one.
6. **A record for every batch (a ledger).** Project, branch, session ID, cost and the result of each check, in a file that is only added to. Auditors and Rekha's model-risk team both ask for it.

```mermaid
flowchart TB
  P["Batch plan<br/>leaf projects first"] --> N["Next project"]
  N --> A["Agent migrates<br/>one project only"]
  A --> G1{"Scope, size and<br/>golden file gates pass?"}
  G1 -->|"no"| STOP["Stop the run<br/>a human investigates"]
  G1 -->|"yes"| G2{"Builds and golden tests<br/>pass on both runtimes?"}
  G2 -->|"no"| STOP
  G2 -->|"yes"| PR["Draft PR in Azure DevOps<br/>ledger entry written"]
  PR --> R["Human review<br/>and merge"]
  R --> N
```

**How it went.** Over six weeks, the batch converted 118 of the 146 project files to SDK style. The run stopped nine times:

| Stops | Cause | What was done |
|---|---|---|
| Two | Real bugs in the agent's method. It kept removing a `<Content>` item that copied a config file to the output folder. | The fix went into the path rules. |
| Four | Flaky legacy tests (they pass or fail at random) | The team fixed them or set them aside. |
| Three | The scope check caught the agent "helpfully" editing a project next to the one it was given | The check stopped the run. |

Arjun reviewed the first ten PRs himself. After that, the teams that own the code reviewed with a checklist, and Arjun checked one PR in five.

**A real-life worked example: codemod plus the rest.** Replacing `ConfigurationManager.AppSettings` lookups across `ApexCore` (the numbers are illustrative):

| Kind of place in the code | Count | Who changes it |
|---|---|---|
| A fixed key, such as `AppSettings["FeeCutoffHour"]` | 1,950 | A Roslyn code fix that the agent wrote and Arjun reviewed once |
| A calculated key, such as `AppSettings["Fee_" + region]` | 290 | The agent, one project at a time |
| Read inside a static constructor, so the timing matters | 60 | The agent suggests, a human decides |

That is 2,300 places, with 15% left for the agent. This is inside the 10–20% range above.

> **Boundary check:** batching assumes that each unit does not depend on the others. Some files are shared, such as `Directory.Build.props` or a common assembly-info file. You cannot change them one project at a time. Change them first, in a PR that a human reviews.

**Edge cases and exceptions:**

- **A project that many others depend on.** Migrating a library used by 40 other projects forces all of them to build again. Build it for both versions, so users on `net48` keep working.
- **Flaky legacy tests stop the run.** Set them aside, with an owner and a date. Never let the agent "fix" a flaky test by making its checks weaker. As a gate, count the assertions before and after.
- **Costs that grow without limit.** One difficult project can use a whole day's budget. The cost limit per project and `max_turns` in the script turn that into a stop, not a large bill.

> **Mini-challenge:** project 37 passes every check on `net48`, but its golden master is different on `net10.0`. The agent suggests: "regenerate the approved file on net10.0". What do you do?

<details><summary>Answer</summary>

Say no, and let the run stop. This is differential testing doing its job. `net48` gives the correct answer, so the difference is a change in behaviour.

1. Find the cause. The usual causes are culture settings, text encoding or a changed API default.
2. Fix the code so that both versions agree.
3. Add the cause to the path rules, so that later projects do not repeat it.

</details>

> **Small team tip:** a startup with five services does not need a batch framework. Use a simple shell loop that:
>
> - runs `claude -p` on one service;
> - then runs your tests;
> - stops if they fail.
>
> That gives 90% of the value. The idea is the same: one unit at a time, a check that can say no, and a stop at the first failure.

### Step 7: people, pairing agents with the engineers who hold the knowledge

The hardest part of legacy work was never the code. The reasons behind the code are in the heads of a few people. Agents cannot interview a developer who has retired. But they can get much more value from the time of the people who *are* still here.

**In plain English:** the agent does the reading and the writing. The expert only has to remember. Then one hour of a busy expert's time produces documents, rules and tests that stay after the expert has left.

**The everyday analogy:** recording memories for a history project. The interviewer prepares for weeks. So the hour with a 90-year-old witness is spent on memories, not on basic facts.

**The knowledge-capture loop:**

1. The agent reads a module and writes the questions.
2. The expert answers them in a short, focused session.
3. The agent writes the answers as "decision archaeology" notes (notes that explain why old decisions were made) in `docs/knowledge/`.
4. It updates the glossary and path rules, and suggests a named characterisation test for each answer.

This is how one question went:

> **Agent's question:** `FeeCalculator.cs:88` halves the base fee for product codes starting with `X9`. There is no comment and no ticket reference. Is this intended, and does the COBOL batch do the same?
>
> **Mainframe specialist's answer:** Yes. X9 accounts came from the bank that we bought. The purchase contract promised these account holders half fees for as long as the account exists. The batch does it in a different paragraph.

That answer became a glossary entry, a line in the fees rule file, and a test called `X9_products_pay_half_fee`. It will now stay after everyone in the room has gone.

Here is the same loop, step by step, using the X9 question:

```mermaid
sequenceDiagram
  participant E as Engineer
  participant A as Agent
  participant K as Mainframe specialist
  participant R as Repo
  E->>A: Read the fees module and draft questions
  A-->>E: Cited questions, including FeeCalculator.cs line 88
  E->>K: Batched questions in a 45-minute session
  K-->>E: X9 accounts get half fees for life, by contract
  E->>A: Record the answer
  A->>R: Knowledge note in docs/knowledge
  A->>R: Glossary entry and a line in the fees rule
  A->>R: Proposed test X9_products_pay_half_fee
  K->>R: Reviewed-by on the note
```

**What made it work:**

- **Protect the experts' time.** The agent prepares everything. Sessions last 45 minutes. Questions are grouped, with file references, and the answers are recorded.
- **A group of three.** Each seam has a knowledge holder, an engineer who does the work, and the agent. The engineer leads. The knowledge holder checks. The agent does the reading and writing.
- **Give people credit.** Every map and knowledge note has a "Reviewed by" field with the name of the expert who checked it. The two mainframe specialists had worried that the programme was about "replacing us with a chatbot". They then saw their names on documents that everyone now relies on. That changed the conversation.
- **Juniors learn faster, with supervision.** At SwiftLaunch, Rohan used the `waitlist-notifier` map to learn the service in one afternoon. Then Pooja checked his understanding: she asked him to explain it *without* the map.

> **Enterprise tip:** put "knowledge capture" in the goals of the knowledge holders, and give it real hours. If it is extra work with no time or reward, it will not happen. The knowledge will then leave when they retire.

**A real-life worked example.** One 45-minute session on the fees module (the numbers are illustrative):

- The agent prepared 12 questions with file references.
- The mainframe specialist answered 10 and left 2 for a colleague.
- The result was 10 knowledge notes, 4 new glossary entries, 3 lines in `fees.md` and 6 suggested named tests.
- When the tests ran, two answers turned out to be partly wrong. Both were corrected in a follow-up of 10 minutes.

> **Boundary check:** knowledge capture records what people remember, and memory can be wrong. For example, an expert remembers a fee rule well, but not that it was changed a year later. Turn every answer into a test before anyone depends on it. It also does not replace planning who will take over. Written notes help a new engineer, but someone must still own the system.

**Edge cases and exceptions:**

- **Two experts disagree.** Record both answers. The test shows what the code does today. The business owner decides what it should do.
- **"It's always been like that."** Do not invent a reason. Record it as **Unknown** in the quirks register, record the behaviour in a test, and name an owner.
- **Answers with customer details.** Experts tell stories about real accounts. Remove names and numbers before a note is committed.

### Old code that works and nobody understands

You find an old job. It has no tests, and one line looks wrong. The urge to clean it is strong. First ask what it costs to leave it alone, and what it costs to be wrong.

**The everyday analogy:** you move into an old house and find a switch that seems to do nothing. You don't cut the wire. You ask the neighbours and watch what changes.

A strange line often answers a real case from long ago, such as a rounding rule or a special customer. So work in this order:

1. Check that you can still build it, start it and restore it.
2. Put the code in source control, and write down what you learn.
3. Find who uses the output, and ask them about the odd numbers.
4. Change it only when there's a reason: a fault, a risk or a needed feature.

When you do replace it, "same as before" isn't a simple yes or no. Measure which functions people really use, because many are dead. Some odd behaviour is a rule that another team depends on.

The table shows the three choices for each behaviour.

| Behaviour | Choice |
|---|---|
| Used and understood | Keep it, and pin it with a test |
| Used but strange | Keep it first, then change it as a separate step |
| Not used | Drop it, after you've checked the logs |

The business owner decides, not the developer or the agent, and you write the decision down. For illustration: a line multiplies a fee by 0.97. Finance says it's a discount from an old contract that still runs. A "tidy" rewrite would have billed those customers more.

**The mistake:** you mix a rebuild with rule changes. Then nobody can tell a new bug from a new rule.

### Moving an agent means moving more than code

An agent's behaviour doesn't live in your code alone. It lives in three places, and a move must carry all three.

**The everyday analogy:** when a shop moves, you move the shelves, but also the stock list and the open customer orders.

The table shows the three parts.

| Part | Examples | What goes wrong if you forget it |
|---|---|---|
| Definition | Instructions, model, settings, tools | The agent answers in a new way |
| Search data | Files, vector stores, chunk settings | It finds other passages, or none |
| Chat state | Open threads or conversations | Users lose their history |

For example, Microsoft's Assistants API has retired. In the newer service, threads map to conversations and runs map to responses. These aren't simple copies.

Plan the move like this:

1. List every agent, with its owner, files, tools and open chats.
2. Save the real source files. Don't rely on the old search store to give them back.
3. Write test questions, and record the old answers while the old system still runs.
4. Move a few agents, compare answers and tool calls, then move in batches.
5. Decide what happens to old chats: copy them, summarise them or let them end.
6. Check the safety settings again, such as which tools need approval.

**The mistake:** the code runs, so the team says it's done. Nobody checked the answers.

### SwiftLaunch: the same loop, in miniature

Vikram took the bank's method and made it small enough for a startup of six people. It took two days instead of twenty minutes, and it worked:

1. **Comprehend.** Pooja ran a mapping session on `waitlist-notifier` in plan mode. Thirty minutes later she had a one-page map, a list of 11 quirks, and a surprise. The scheduler depended on a `TZ` (time zone) environment variable that was set only in the old container definition. So "send at 9 a.m." meant 9 a.m. US Eastern time, not UTC (world standard time).
2. **Pin.** Amit asked Claude to write snapshot tests (tests that save the exact output). They create the exact email for 40 waitlist cases, such as a spot opens, a waitlist closes, a second sign-up, or a user who unsubscribed. They record which users get an email and when.
3. **Change, in three PRs, not one.**
   - PR 1: only the Node upgrade, snapshots unchanged.
   - PR 2: the TypeScript conversion, snapshots unchanged.
   - PR 3: SMS, with new snapshots for the new behaviour.
4. **Verify.** Ritu ran the old and new containers side by side for a day, using a copy of the waitlist table. Then she compared the logs of outgoing messages.

Vikram's summary to you: *"Same work, but three PRs that someone could review, instead of one that nobody could. And we found the time zone problem before customers did."*

> **Boundary check:** the side-by-side run worked because both containers wrote to logs, not to real customers. If you run a notifier twice on live data, every email is sent twice. Before you compare, point both copies to a test provider or a message sink. A sink receives messages and sends nothing.

> **Mini-challenge:** the old container had `TZ` set to US Eastern, and the new one runs in UTC. In January, when does the new container send the "9 a.m." waitlist email, in US Eastern time?

<details><summary>Answer</summary>

At 4 a.m.

- In January, US Eastern time is five hours behind UTC.
- So 9 a.m. UTC is 4 a.m. Eastern.
- Every email arrives five hours early (four hours early in summer).

The fix is to make the time zone a clear setting with a test. It should not depend by accident on the container definition.

</details>

Here are the two attempts side by side:

```mermaid
flowchart TB
  subgraph first["First attempt, 20 minutes"]
    x1["One prompt<br/>upgrade, TypeScript and SMS"] --> x2["37 files in one PR<br/>nobody knows what the same means"]
  end
  subgraph loop["The loop, two days"]
    m["Map in plan mode<br/>11 quirks and the TZ surprise"] --> t["Snapshot tests<br/>40 waitlist scenarios"]
    t --> p1["PR 1: Node upgrade<br/>snapshots unchanged"]
    p1 --> p2["PR 2: TypeScript<br/>snapshots unchanged"]
    p2 --> p3["PR 3: SMS<br/>new snapshots for the new behaviour"]
    p3 --> v["Old and new side by side<br/>for a day, message logs compared"]
  end
```

## Small team vs enterprise: the trade-offs

A few forgotten services are a different job from a mainframe and many repos. Compare the challenges first.

### SwiftLaunch

| | SwiftLaunch (6 engineers, a few services) |
|---|---|
| **Challenges** | A few services that nobody remembers. No tests. The first author has left. Pressure to build features, not to study old code. |
| **Available solutions** | A mapping session in plan mode. Snapshot or golden-master tests with the existing test runner. Small PRs. A side-by-side run in a second Container Apps revision (another running version). |
| **How to choose** | Map and record only the service that you are about to change. Skip anything that you will delete within three months. |
| **Advantages** | Fast. A whole service can be mapped and tested in a day or two. Everyone can read the map. |
| **Disadvantages** | Nobody knows the old history, so nobody can check the map well. So runtime evidence (logs, a side-by-side run) matters more. |
| **Hidden costs** | Snapshot tests that are approved without being read. The wish to skip the tests "just this once". Tokens spent mapping the same service again because the map was not committed. |

### ApexBank

> **Sandeep:** "Nearly three days of maps and tests, for one hour of change?"
>
> **Arjun:** "Yes. Last time we started with the change, and I got a report of 39 pages."

| | ApexBank (650 engineers, 1,400 repos, mainframe) |
|---|---|
| **Challenges** | Repos much bigger than any context window. 11% coverage. Knowledge held by a few people who will soon retire. COBOL's own rules. CAB and auditors. A fixed infrastructure deadline. |
| **Available solutions** | Checked comprehension packs. Characterisation and differential tests on both versions of .NET. Strangler fig behind APIM. Batch migration with the Agent SDK and fixed checks. Path-scoped rules, indexes and explorer subagents. Knowledge-capture sessions. |
| **How to choose** | Choose seams by value, risk and how easily you can compare old and new. Start read-only. Use codemods wherever a rule exists, and agents for the rest. Never let an agent rewrite COBOL. |
| **Advantages** | Understanding that took months now takes weeks. Knowledge gets written down. Migrations have evidence and can be audited. Experts spend their time checking, not reading. |
| **Disadvantages** | Slower to start. Needs a platform setup (Foundry, fixed model versions, managed settings). Depends on rare experts to check the work. |
| **Hidden costs** | Expert hours for reviews. Keeping maps up to date as code changes. Windows build agents for `net48` tests. Systems for parallel runs. The ledger and evidence for model-risk reviews. |

> **How to choose:** if the code has no tests, the agent's first PR **adds tests and changes nothing else**. If the knowledge is not written down, the agent's first session **writes it down**. Only then let an agent change behaviour, one seam at a time, behind a check that can say no.

## The Claude + Azure blueprint

These are rules, a subagent, a skill, prompts and tests from the bank's repo. They help the agent read carefully before it edits.

Everything below is in the `ApexCore` repo, except the COBOL rule file, which is in the mainframe mirror repo. The connection to Claude comes from the managed settings in [Chapter 9](#agentic-enterprise): Foundry behind the APIM gateway, Entra tokens, fixed model deployments, OpenTelemetry and the sandbox. So this chapter adds only what legacy work needs.

> **Watch out!** Two facts about the platforms affect this setup. Claude Code's sandbox is not available on native Windows. And `net48` tests need Windows. So Arjun's engineers run Claude Code in WSL2 (Linux inside Windows) on their Dev Boxes (cloud developer machines) for understanding code and writing tests. The `net48` build and test checks run on Windows build agents in the pipeline. Check what each one currently supports before you copy this.

### 1. The legacy `CLAUDE.md`

It is short and exact. It focuses on what an agent would otherwise get wrong. The glossary and index are imported, not pasted in.

```markdown
# ApexCore: instructions for Claude

ApexCore is ApexBank's core banking service layer: .NET Framework 4.8, about 2.1 million lines,
146 projects. Real money moves through this code every night. Correctness beats elegance, always.

@docs/glossary.md
@docs/agent-index.md

## Golden rules
1. Map before you change. If docs/maps/PROJECT.md is missing or marked stale, run /map-module first.
2. Never change behaviour during a refactor or migration. If something looks like a bug, add it to
   docs/quirks.md and carry on. Fixing it is a separate, approved change.
3. Money is decimal. Never double or float. Never call Math.Round without an explicit MidpointRounding.
4. Keep every rounding call exactly as written. The EOD COBOL batch rounds halves away from zero;
   .NET's default is banker's rounding. Nightly reconciliation depends on the two agreeing.
5. Don't modernise idioms on the side: no async conversions, LINQ rewrites, renames or
   "simplifications" outside the task.
6. Never edit files under tests/**/Approved/. Golden masters are approved by humans only.
7. Never claim code is dead without runtime evidence. Text search misses reflection, the XML
   container config and stored procedures.
8. Stay in scope: touch only the project named in the task and its test project.

## Build and test
- Whole solution (Windows only): msbuild ApexCore.sln /p:Configuration=Release /m
- One SDK-style project: dotnet build src/PROJECT -c Release -f net48
- Characterisation tests: dotnet test tests/PROJECT.CharacterisationTests -f net48
- After multi-targeting, run the same tests with -f net10.0 as well. Outputs must be identical.

## How wiring works here (so you don't miss callers)
- Container registrations are in config/container.xml, by type name.
- WCF endpoints are declared in each host's web.config under system.serviceModel.
- Reports call stored procedures directly. Search db/procs/ as well as the C#.
- ApexCore.Common.TypeFactory creates handler types from names stored in the FeatureHandlers table.

## Where knowledge lives
- Module maps: docs/maps/. Decision archaeology: docs/knowledge/. Quirks register: docs/quirks.md.
- COBOL lives in the read-only apex-mainframe-mirror repo. Explain it; never propose edits to it.
- Required reviewers by path are set in Azure Repos branch policies. Fees changes need the core team.
```

> **Boundary check:** `CLAUDE.md` is advice. It does not force anything. The model reads it at the start of every session and usually follows it. But only the deny rule, the hook and the pipeline check in sections 3 and 8 really guarantee "never edit golden masters".

### 2. Path-scoped rules

This rule loads only when Claude works on the fees project or its tests. Every line came from a comprehension session or a knowledge-capture answer.

```markdown
---
paths:
  - "src/ApexCore.Fees/**"
  - "tests/ApexCore.Fees.CharacterisationTests/**"
---
# Fees module

- Fee amounts are decimal, rounded to 2 places with MidpointRounding.AwayFromZero to match the
  EOD COBOL fee job. Background: docs/knowledge/fees-rounding.md.
- Product codes starting X9 are student accounts from the acquired bank. They pay half the base
  fee for the life of the account. Pinned by X9_products_pay_half_fee. Never remove.
- Dormant accounts (status D) pay no maintenance fee.
- Fee schedules are effective-dated. Always look them up with the as-of date, never "today".
- The project file copies FeeSchedules.config to the output folder with a Content item.
  Keep it when converting to SDK-style.
```

This second rule is in the mainframe mirror repo, as `.claude/rules/cobol.md`:

```markdown
---
paths:
  - "**/*.cbl"
  - "**/*.cpy"
  - "**/*.jcl"
---
# COBOL mirror (read-only)

- This repo is a read-only mirror. Never propose edits to COBOL, copybooks or JCL.
- When explaining a paragraph, cite program and line, follow PERFORM chains, and list what you
  cannot see: compiler options, values set in other programs, JCL parameters, dataset definitions.
- Decode copybooks into tables: level, field, PIC, usage (for example COMP-3), decimals, meaning.
- Flag every ROUNDED, every truncating MOVE or COMPUTE, every SORT (EBCDIC collation) and every
  condition-code check. Those are where translations go wrong.
- Never write C# or Java "equivalents" unless the task says it is a draft for expert review.
```

### 3. Settings: skip the noise, protect the golden files

Read the `deny` list first. It names what the agent must not read, and what it must not edit:

```json
{
  "permissions": {
    "allow": [
      "Bash(dotnet build *)",
      "Bash(dotnet test *)",
      "Bash(git status)",
      "Bash(git diff *)"
    ],
    "ask": [
      "Bash(msbuild *)",
      "Bash(git commit *)"
    ],
    "deny": [
      "Read(./**/*.Designer.cs)",
      "Read(./**/Service References/**)",
      "Read(./packages/**)",
      "Read(./**/bin/**)",
      "Read(./**/obj/**)",
      "Edit(./tests/**/Approved/**)",
      "Bash(git push *)",
      "WebFetch"
    ]
  },
  "claudeMdExcludes": [
    "**/third_party/**/CLAUDE.md"
  ],
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          { "type": "command", "command": "python .claude/hooks/protect_golden.py" }
        ]
      }
    ]
  }
}
```

ApexBank's managed settings include `allowManagedPermissionRulesOnly` and `allowManagedHooksOnly`. So the platform team sends these repo rules and the hook through the private plugin marketplace. The repo cannot add them on its own. The content is the same in both cases. Check the settings docs for the exact pattern format of `claudeMdExcludes`.

The deny rule and the hook cover the same thing on purpose. The hook gives the agent a clear reason, so it does not keep trying again:

> **Mini-challenge:** the deny rule and the hook both cover `Edit` and `Write`. Could the agent use a shell command to copy a `.received.txt` file over the `.approved.txt` file?

<details><summary>Answer</summary>

Neither control sees it. The hook only matches `Edit|Write`, and the deny rule is on `Edit`.

What stops it:

- `cp` is not on the allow list.
- So an interactive session asks a human.
- A run with nobody watching has no one to approve it.

The last protection is the check in the batch script that the golden files are unchanged.

</details>

```python
#!/usr/bin/env python3
"""PreToolUse hook: block edits to approved golden masters. Exit code 2 blocks the tool call."""
import json
import sys

event = json.load(sys.stdin)
path = (event.get("tool_input") or {}).get("file_path", "").replace("\\", "/")

if "/Approved/" in path or path.endswith(".approved.txt"):
    print(
        f"Blocked: {path} is a human-approved golden master. "
        "Run the tests so they write a .received.txt file, then ask a human to review and approve it.",
        file=sys.stderr,
    )
    sys.exit(2)

sys.exit(0)
```

### 4. The explorer subagent

This is `.claude/agents/legacy-explorer.md`. It has read-only tools, its own context window and a strict format for its answer. So the main session gets one page, not a huge pile of text.

```markdown
---
name: legacy-explorer
description: Read-only explorer for the ApexCore estate. Use proactively before changing an unfamiliar area, to trace call paths, find every caller of a type, or locate data access. Returns a short, cited summary and never edits.
tools: Read, Grep, Glob
model: sonnet
maxTurns: 40
---

You explore a 20-year-old .NET Framework 4.8 codebase for a bank. You never edit anything.

How to search
- Start from docs/agent-index.md, then the module's map in docs/maps/ if one exists.
- Text search misses wiring. For every type you trace, also search config/container.xml
  (registrations by type name), every web.config (WCF endpoints), db/procs/ (stored procedures),
  and calls to TypeFactory.Create and Type.GetType.
- Skip generated code: *.Designer.cs, Service References, bin, obj, packages.

What to return (one page, no more)
1. The answer, in plain English.
2. Evidence: one bullet per claim, with file:line.
3. A label on every claim: Confirmed, Read or Inferred. Never present Inferred as fact.
4. What you could not see: runtime config, reflection targets, other repos.
5. Open questions for the module's knowledge holder.
```

### 5. The "map this module" skill

This is `.claude/skills/map-module/SKILL.md`. It runs in a forked (separate) context and writes exactly one file.

```markdown
---
name: map-module
description: Build a verified comprehension pack for one legacy module (map, call graph, data flow, glossary terms, quirks, open questions) and save it under docs/maps. Use when asked to map, explain or document a module, or before changing a module that has no map.
allowed-tools: Read, Grep, Glob, Write
context: fork
---

# Map one module

Input: a project or folder name, for example ApexCore.Fees.

1. Read docs/agent-index.md and docs/glossary.md. Note which glossary terms apply.
2. Use the legacy-explorer subagent, in parallel where you can, to find:
   a. entry points: WCF and ASMX operations, scheduled tasks, public classes used by other projects;
   b. every caller of those entry points, including through config/container.xml and TypeFactory;
   c. data access: tables, stored procedures, files and queues, read or write, and in what order.
3. Write docs/maps/MODULE.md (MODULE is the module name) with exactly these sections:
   - Purpose: one paragraph a new joiner understands.
   - Entry points: a table of operation, file:line and number of callers.
   - Call graph: a Mermaid flowchart with at most 14 nodes and quoted labels.
   - Data touched: a table of object, read or write, and file:line.
   - Business rules: one bullet each, with file:line and a label: Confirmed, Read or Inferred.
   - New glossary terms: term, meaning, evidence. Do not edit docs/glossary.md yourself.
   - Quirks: anything odd, with file:line. Do not fix anything.
   - Open questions: numbered, each naming the role most likely to know the answer.
   - Verification: "Reviewed by: pending". Only a human fills this in.
4. Write nothing outside docs/maps/. Change no code.
5. End by listing every Inferred claim, so the reviewer checks those first.
```

### 6. The characterisation-test generation prompt

It is saved as a prompt to use again, in `docs/prompts/characterise.md`. Notice the two hard stops: one so a human can approve the input list, and one for any seam.

```plaintext
Goal: pin today's behaviour of ApexCore.Fees.FeeCalculator.MonthlyMaintenanceFee with
characterisation tests. Do not change production code in this task.

1. Read docs/maps/ApexCore.Fees.md and docs/glossary.md. Use legacy-explorer for anything missing.
2. List every branch in the method and the inputs that reach it, with file:line.
3. Propose an input matrix as a table. Include at least:
   - every product family in the fee schedule, plus X9 products;
   - statuses A and D; staff and non-staff;
   - balances at, one cent below and one cent above the waiver threshold;
   - base fees and proration that land exactly on a half-cent before rounding;
   - as-of dates at month-end, 28 and 29 February, and on a fee-schedule change date.
4. STOP. Show me the matrix and wait for my approval.
5. After approval, write xUnit 2.x tests in tests/ApexCore.Fees.CharacterisationTests:
   - one golden-master test that runs the whole matrix and compares the output with
     Approved/FeeCalculator.MonthlyMaintenanceFee.approved.txt;
   - one named test per business rule in the map, for example X9_products_pay_half_fee;
   - a fake IFeeScheduleRepository; no database, no network, no DateTime.Now.
6. If you need a seam, STOP and propose the smallest one as a separate change. Don't add it yourself.
7. Run the tests. The first run writes a .received.txt file. Never create or edit .approved.txt files.
8. Summarise: rows in the matrix, branches covered, quirks found (with file:line), and anything
   you could not cover.
```

### 7. An example characterisation test in C# (xUnit) for a .NET Framework class

First, the old class, made simpler for this chapter. It is plain C# 7.3, which `net48` projects use by default.

```csharp
// src/ApexCore.Fees/FeeCalculator.cs  (.NET Framework 4.8, simplified)
using System;

namespace ApexCore.Fees
{
    public class FeeCalculator
    {
        private readonly IFeeScheduleRepository _schedules;

        public FeeCalculator(IFeeScheduleRepository schedules)
        {
            _schedules = schedules;
        }

        public decimal MonthlyMaintenanceFee(Account account, DateTime asOf)
        {
            var schedule = _schedules.ForProduct(account.ProductCode, asOf);
            if (account.Status == "D") return 0m;
            if (account.AverageDailyBalance >= schedule.WaiverThreshold) return 0m;

            var fee = schedule.BaseFee;
            if (account.ProductCode.StartsWith("X9")) fee = fee / 2;
            if (account.IsStaff) fee = 0m;

            var proration = account.ProrationFactor(asOf);
            return Math.Round(fee * proration, 2, MidpointRounding.AwayFromZero);
        }
    }

    public class Account
    {
        public string ProductCode { get; set; }
        public string Status { get; set; }
        public decimal AverageDailyBalance { get; set; }
        public bool IsStaff { get; set; }
        public DateTime OpenedOn { get; set; }

        public decimal ProrationFactor(DateTime asOf)
        {
            var monthStart = new DateTime(asOf.Year, asOf.Month, 1);
            if (OpenedOn <= monthStart) return 1m;
            var daysInMonth = DateTime.DaysInMonth(asOf.Year, asOf.Month);
            return (daysInMonth - OpenedOn.Day + 1) / (decimal)daysInMonth;
        }
    }
}
```

Now the characterisation tests.

- One golden master covers the whole set of inputs: 3 × 2 × 4 × 3 × 3 × 2 = 432 rows.
- Two named tests record the most important rules. So a failure tells you *which* promise broke.

```csharp
// tests/ApexCore.Fees.CharacterisationTests/FeeCalculatorCharacterisationTests.cs
using System;
using System.Globalization;
using System.IO;
using System.Runtime.CompilerServices;
using System.Text;
using ApexCore.Fees;
using Xunit;

namespace ApexCore.Fees.CharacterisationTests
{
    public class FeeCalculatorCharacterisationTests
    {
        // A leap day on purpose: proration divides by 29 here.
        private static readonly DateTime AsOf = new DateTime(2024, 2, 29);
        private static readonly DateTime OpenedLongAgo = new DateTime(2019, 6, 1);

        [Fact]
        public void MonthlyMaintenanceFee_matches_golden_master()
        {
            var productCodes = new[] { "CHK1", "SAV2", "X9ST" };
            var statuses = new[] { "A", "D" };
            var balances = new[] { 0m, 1499.99m, 1500.00m, 1500.01m };
            var baseFees = new[] { 12.00m, 12.25m, 0.05m };   // X9 halves 12.25 to 6.125: a half-cent
            var openedDates = new[] { OpenedLongAgo, new DateTime(2024, 2, 15), new DateTime(2024, 2, 29) };
            var staffFlags = new[] { false, true };

            var output = new StringBuilder();
            foreach (var product in productCodes)
            foreach (var status in statuses)
            foreach (var balance in balances)
            foreach (var baseFee in baseFees)
            foreach (var opened in openedDates)
            foreach (var isStaff in staffFlags)
            {
                var calculator = CreateCalculator(baseFee, waiverThreshold: 1500.00m);
                var account = new Account
                {
                    ProductCode = product,
                    Status = status,
                    AverageDailyBalance = balance,
                    IsStaff = isStaff,
                    OpenedOn = opened
                };

                var fee = calculator.MonthlyMaintenanceFee(account, AsOf);

                output.AppendLine(string.Join("|",
                    product,
                    status,
                    Money(balance),
                    Money(baseFee),
                    opened.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    isStaff ? "staff" : "customer",
                    "=> " + Money(fee)));
            }

            Approve(output.ToString(), "FeeCalculator.MonthlyMaintenanceFee");
        }

        [Fact]
        public void X9_products_pay_half_fee()
        {
            var calculator = CreateCalculator(baseFee: 12.00m, waiverThreshold: 1500.00m);
            var account = new Account { ProductCode = "X9ST", Status = "A", AverageDailyBalance = 10m, OpenedOn = OpenedLongAgo };

            Assert.Equal(6.00m, calculator.MonthlyMaintenanceFee(account, AsOf));
        }

        [Fact]
        public void Half_cent_fees_round_away_from_zero_to_match_the_EOD_batch()
        {
            // 12.25 / 2 = 6.125. Banker's rounding would give 6.12. The COBOL batch gives 6.13.
            var calculator = CreateCalculator(baseFee: 12.25m, waiverThreshold: 1500.00m);
            var account = new Account { ProductCode = "X9ST", Status = "A", AverageDailyBalance = 10m, OpenedOn = OpenedLongAgo };

            Assert.Equal(6.13m, calculator.MonthlyMaintenanceFee(account, AsOf));
        }

        private static FeeCalculator CreateCalculator(decimal baseFee, decimal waiverThreshold)
        {
            var schedule = new FeeSchedule { BaseFee = baseFee, WaiverThreshold = waiverThreshold };
            return new FeeCalculator(new FakeFeeScheduleRepository(schedule));
        }

        private static string Money(decimal value)
        {
            return value.ToString("0.00", CultureInfo.InvariantCulture);
        }

        // A tiny approval-testing helper. Libraries such as Verify do this too; check their framework support.
        private static void Approve(string received, string name, [CallerFilePath] string sourceFile = "")
        {
            var folder = Path.Combine(Path.GetDirectoryName(sourceFile), "Approved");
            var approvedPath = Path.Combine(folder, name + ".approved.txt");
            var receivedPath = Path.Combine(folder, name + ".received.txt");
            var normalised = received.Replace("\r\n", "\n");

            Directory.CreateDirectory(folder);
            if (!File.Exists(approvedPath))
            {
                File.WriteAllText(receivedPath, normalised);
                Assert.Fail("No approved file yet. A human must review " + receivedPath + " and rename it to .approved.txt.");
            }

            var approved = File.ReadAllText(approvedPath).Replace("\r\n", "\n");
            if (approved != normalised)
            {
                File.WriteAllText(receivedPath, normalised);
                Assert.Fail("Behaviour changed. " + FirstDifference(approved, normalised) + " Full output: " + receivedPath);
            }
        }

        private static string FirstDifference(string approved, string received)
        {
            var a = approved.Split('\n');
            var r = received.Split('\n');
            for (var i = 0; i < Math.Max(a.Length, r.Length); i++)
            {
                var left = i < a.Length ? a[i] : "(missing)";
                var right = i < r.Length ? r[i] : "(missing)";
                if (left != right)
                {
                    return "Line " + (i + 1) + ": approved '" + left + "' but received '" + right + "'.";
                }
            }
            return "No line differs.";
        }
    }

    internal sealed class FakeFeeScheduleRepository : IFeeScheduleRepository
    {
        private readonly FeeSchedule _schedule;

        public FakeFeeScheduleRepository(FeeSchedule schedule)
        {
            _schedule = schedule;
        }

        public FeeSchedule ForProduct(string productCode, DateTime asOf)
        {
            return _schedule;
        }
    }
}
```

Suppose Karan's "simplified rounding call" had met these tests. `Half_cent_fees_round_away_from_zero_to_match_the_EOD_batch` would have failed within seconds. Its name says exactly which business promise was broken.

The test project starts on `net48` only. Later `ApexCore.Fees` is built for both versions. Then the batch script below switches the test project to both, and the **same approved file** must pass on each:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <!-- Phase 1: <TargetFramework>net48</TargetFramework>. Phase 2, after the library multi-targets: -->
    <TargetFrameworks>net48;net10.0</TargetFrameworks>
    <IsPackable>false</IsPackable>
  </PropertyGroup>
  <ItemGroup>
    <!-- Pin to the versions approved on your internal Azure Artifacts feed -->
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="17.12.0" />
    <PackageReference Include="xunit" Version="2.9.2" />
    <PackageReference Include="xunit.runner.visualstudio" Version="2.8.2" />
  </ItemGroup>
  <ItemGroup>
    <ProjectReference Include="..\..\src\ApexCore.Fees\ApexCore.Fees.csproj" />
  </ItemGroup>
</Project>
```

### 8. The batch-migration script with the Agent SDK

It works on one project at a time. The agent makes the edit. **The script** runs every check. The first failure stops the whole run. When you read it, look for the places where it says stop. It runs on a Windows build agent, because the `net48` tests need Windows.

```python
#!/usr/bin/env python3
"""migrate_batch.py: migrate ApexCore projects one at a time, verify each, stop on first failure.

Runs on a self-hosted Windows build agent in the spoke VNet (net48 tests need Windows).
The pipeline sets CLAUDE_CODE_USE_FOUNDRY, ANTHROPIC_FOUNDRY_BASE_URL (the APIM AI gateway)
and the pinned ANTHROPIC_DEFAULT_*_MODEL deployment names. Nothing secret lives in this file.
"""
import argparse
import asyncio
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

from claude_agent_sdk import ClaudeAgentOptions, ResultMessage, query

REPO = Path(__file__).resolve().parents[1]
PLAN = REPO / "migration" / "batch-plan.json"   # ordered list of project paths, leaf projects first
OUT = Path(os.environ.get("BUILD_ARTIFACTSTAGINGDIRECTORY", REPO.parent)) / "migration-out"
LEDGER = OUT / "ledger.jsonl"                   # append-only audit trail, published by the pipeline
GATEWAY_SCOPE = os.environ["APEX_GATEWAY_SCOPE"]
MAX_FILES_CHANGED = 25
MAX_COST_USD_PER_PROJECT = 8.00                 # the SDK's estimate; Foundry bills in CCU
TFMS = ("net48", "net10.0")

PROMPT = """Migrate exactly ONE project: {project}

Task: convert {project}/{name}.csproj to an SDK-style project that multi-targets net48 and net10.0.

Rules:
- Touch only files under {project}/. Never edit tests, Approved/ files or other projects.
- Keep every public type and signature identical. Keep every Content and None item that copies files.
- Where an API is missing on net10.0, use an adapter or an "#if NET48" block, and list each one in
  {project}/MIGRATION-NOTES.md with file and line.
- Do not fix bugs or modernise code. Record anything suspicious in MIGRATION-NOTES.md instead.
- When you have finished, run: dotnet build {project} -c Release
- Reply with a summary of at most five lines.
"""


def sh(*cmd, timeout=1800):
    """Run a command in the repo. On Windows, shutil.which finds az.cmd and friends."""
    exe = shutil.which(cmd[0]) or cmd[0]
    result = subprocess.run([exe, *cmd[1:]], cwd=REPO, capture_output=True, text=True, timeout=timeout)
    return result.returncode, result.stdout + result.stderr


def must(*cmd):
    code, out = sh(*cmd)
    if code:
        sys.exit(f"Command failed: {' '.join(cmd)}\n{out[-2000:]}")
    return out


def refresh_gateway_token():
    """Entra tokens last about an hour, so fetch a fresh one for every project."""
    token = must("az", "account", "get-access-token", "--scope", GATEWAY_SCOPE,
                 "--query", "accessToken", "-o", "tsv").strip()
    os.environ["ANTHROPIC_FOUNDRY_AUTH_TOKEN"] = token


def changed_files():
    out = must("git", "status", "--porcelain", "--untracked-files=all")
    files = []
    for line in out.splitlines():
        path = line[3:].split(" -> ")[-1].strip().strip('"').replace("\\", "/")
        if path:
            files.append(path)
    return files


def already_handled(project, name, branch):
    csproj = (REPO / project / f"{name}.csproj").read_text(encoding="utf-8-sig")
    if 'Sdk="Microsoft.NET.Sdk' in csproj:
        return True                                   # merged in an earlier batch
    return bool(must("git", "ls-remote", "--heads", "origin", branch).strip())   # PR already open


def enable_second_runtime(name):
    """A deterministic edit made by this script, not the agent: the test project gains net10.0."""
    csproj = REPO / "tests" / f"{name}.CharacterisationTests" / f"{name}.CharacterisationTests.csproj"
    text = csproj.read_text(encoding="utf-8-sig")
    if "net10.0" not in text:
        text = text.replace("<TargetFramework>net48</TargetFramework>",
                            "<TargetFrameworks>net48;net10.0</TargetFrameworks>")
        csproj.write_text(text, encoding="utf-8")


def verify(project, name):
    """Deterministic gates. The agent never decides whether its own work passed."""
    files = changed_files()
    if not files:
        return False, "the agent changed nothing"
    outside = [f for f in files if not f.startswith(project + "/")]
    if outside:
        return False, f"edited outside scope: {outside[:5]}"
    if len(files) > MAX_FILES_CHANGED:
        return False, f"{len(files)} files changed; the limit is {MAX_FILES_CHANGED}"
    if any("/Approved/" in f for f in files):
        return False, "golden files were touched"

    enable_second_runtime(name)
    tests = f"tests/{name}.CharacterisationTests"
    for tfm in TFMS:
        code, log = sh("dotnet", "build", project, "-c", "Release", "-f", tfm)
        if code:
            return False, f"build failed on {tfm}\n{log[-3000:]}"
        code, log = sh("dotnet", "test", tests, "-c", "Release", "-f", tfm)
        if code:
            return False, f"characterisation tests failed on {tfm}\n{log[-3000:]}"

    # Everything that depends on this project must still build. MSBuild comes from VS Build Tools.
    code, log = sh("msbuild", "ApexCore.sln", "/p:Configuration=Release", "/m", "/v:minimal", timeout=3600)
    if code:
        return False, f"full solution build failed\n{log[-3000:]}"
    return True, "all gates passed"


async def run_agent(project, name):
    options = ClaudeAgentOptions(
        cwd=str(REPO),
        model="sonnet",                     # resolves to the pinned deployment in ANTHROPIC_DEFAULT_SONNET_MODEL
        permission_mode="acceptEdits",      # file edits are allowed; other tools are limited below
        allowed_tools=["Read", "Grep", "Glob", "Edit", "Write", f"Bash(dotnet build {project} *)"],
        disallowed_tools=["WebFetch", "WebSearch"],
        setting_sources=["project"],        # load the repo's CLAUDE.md, rules and hooks
        max_turns=40,
    )
    result = None
    async for message in query(prompt=PROMPT.format(project=project, name=name), options=options):
        if isinstance(message, ResultMessage):
            result = message
    if result is None:
        return False, 0.0, None
    return (not result.is_error), (result.total_cost_usd or 0.0), result.session_id


def record(entry):
    OUT.mkdir(parents=True, exist_ok=True)
    entry["at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    with LEDGER.open("a", encoding="utf-8") as ledger:
        ledger.write(json.dumps(entry) + "\n")


async def main(batch_size):
    must("git", "fetch", "origin", "main")
    must("git", "checkout", "--detach", "origin/main")
    plan = json.loads(PLAN.read_text(encoding="utf-8"))

    done = 0
    for project in plan["projects"]:              # for example "src/ApexCore.Fees"
        if done >= batch_size:
            break
        name = Path(project).name
        branch = f"migrate/sdk-style/{name.lower()}"
        if already_handled(project, name, branch):
            continue

        must("git", "checkout", "-B", branch, "origin/main")
        refresh_gateway_token()
        ok, cost, session_id = await run_agent(project, name)

        if not ok:
            passed, reason = False, "the agent run ended with an error"
        elif cost > MAX_COST_USD_PER_PROJECT:
            passed, reason = False, f"estimated cost ${cost:.2f} is over the per-project limit"
        else:
            passed, reason = verify(project, name)

        record({"project": project, "branch": branch, "session": session_id,
                "cost_usd_estimate": round(cost, 2), "passed": passed, "reason": reason[:500]})

        if not passed:
            _, diff = sh("git", "diff")
            (OUT / f"{name}.failed.diff").write_text(diff, encoding="utf-8")
            print(f"STOP: {project}: {reason}", file=sys.stderr)
            sys.exit(1)                             # stop the whole run; a human investigates

        must("git", "add", "-A")
        must("git", "commit", "-m", f"{name}: SDK-style project, multi-target net48 and net10.0")
        must("git", "push", "-u", "origin", branch)
        must("az", "repos", "pr", "create", "--draft", "true",
             "--source-branch", branch, "--target-branch", "main",
             "--title", f"{name}: SDK-style, net48 and net10.0 (agent batch)",
             "--description", f"All gates passed. Agent session {session_id}. See MIGRATION-NOTES.md.")
        done += 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--batch-size", type=int, default=3)
    asyncio.run(main(parser.parse_args().batch_size))
```

Some design choices to notice:

- **The agent cannot grade its own work.** Every check is normal code. The agent's opinion of its own work is not one of the checks.
- **Tools outside the allow-list need approval, and nobody is there to give it** in a run that nobody watches. Check the SDK's permission docs for exactly what your version does with tool requests that are not approved. If you want clear, recorded refusals, add a `can_use_tool` callback.
- **The script turns on the second .NET version, not the agent.** It is a simple, fixed edit, so a fixed tool does it.
- **Stopping leaves evidence.** The ledger line and the failed diff are saved with the pipeline's output files (artefacts).
- **The Windows build agent has no Claude Code sandbox.** So other controls make up for it:
  - a short list of tools;
  - a build agent that is thrown away after use (ephemeral);
  - no secrets, only a workload identity (an account for the job) that can reach just the gateway;
  - the spoke network's firewall.

### 9. Running the batch in Azure Pipelines

There is no official Claude integration for Azure Pipelines, so you run the SDK yourself in a job. A person starts this one by hand, one small batch at a time.

```yaml
# azure-pipelines/migrate-batch.yml
trigger: none
pr: none

pool:
  name: apex-win-build-spoke          # self-hosted Windows agents in the spoke VNet, no internet egress

variables:
  CLAUDE_CODE_USE_FOUNDRY: '1'
  ANTHROPIC_FOUNDRY_BASE_URL: 'https://ai-gateway.apex.internal/anthropic'   # APIM AI gateway, Chapter 9
  ANTHROPIC_DEFAULT_OPUS_MODEL: 'claude-opus-5-5-pinned'
  ANTHROPIC_DEFAULT_SONNET_MODEL: 'claude-sonnet-5-5-pinned'
  ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-haiku-5-5-pinned'
  APEX_GATEWAY_SCOPE: 'api://apex-ai-gateway/.default'

steps:
  - checkout: self
    persistCredentials: true          # lets the script push its branch

  - script: pip install --index-url $(INTERNAL_PYPI_URL) claude-agent-sdk
    displayName: Install the Agent SDK from the internal feed

  - task: AzureCLI@2
    displayName: Migrate one batch, stop on the first failure
    inputs:
      azureSubscription: sc-apex-ai-migration-wif   # workload identity federation, gateway access only
      scriptType: ps
      scriptLocation: inlineScript
      inlineScript: python migration/migrate_batch.py --batch-size 3
    env:
      AZURE_DEVOPS_EXT_PAT: $(System.AccessToken)  # used by az repos pr create

  - publish: $(Build.ArtifactStagingDirectory)/migration-out
    artifact: migration-ledger
    condition: always()
```

The Agent SDK runs the Claude Code CLI (command-line tool). Recent Python SDK releases include the CLI, but check the SDK docs. If your agents need to install it separately, mirror npm through Azure Artifacts.

### Legacy risk checklist

> **Karan:** "Twelve boxes, for a clean-up?"
>
> **Arjun:** "Which one would you leave out?"

Karan reads the list twice, and then books an hour with a mainframe specialist. Do this check before any agent changes a legacy module:

- [ ] A comprehension pack exists, was reviewed by a named knowledge holder, and matches the current code.
- [ ] Characterisation tests are in place, and you have **proved that they can fail**.
- [ ] Every quirk is labelled Keep, Bug or Unknown, and has an owner.
- [ ] Does the change touch money, dates, rounding, text encoding, sorting or time zones? Then specific tests for those exist first.
- [ ] Runtime evidence across a full business cycle supports any "dead code" claim.
- [ ] You searched for hidden connections: the container XML, `web.config`, reflection factories, stored procedures, reports.
- [ ] The change is one seam and one project, and you can undo it with a routing change or a revert.
- [ ] Both versions of .NET give exactly the same golden-master output.
- [ ] For COBOL, the agent only explains and writes documents. Changes go through the mainframe team's own process.
- [ ] The knowledge holder is named as a reviewer and is available this week.
- [ ] The CAB record contains the evidence: check results, the ledger entry and the parallel-run report.
- [ ] The team has practised the rollback in UAT.

### Guardrails checklist

The twelve boxes above are for one module. These ten are for the setup around every session:

- [ ] Comprehension sessions start in plan mode.
- [ ] Explorer subagents are read-only (`Read`, `Grep`, `Glob`).
- [ ] A deny rule **and** a hook protect the golden masters.
- [ ] `Read` is denied on generated and copied-in code. Secrets are kept out of the repo and covered by `sandbox.filesystem.denyRead`.
- [ ] Path-scoped rules contain every business rule that an agent could break.
- [ ] Batch runs: one project per PR, fixed checks, stop at the first failure, one ledger line per project.
- [ ] A cost limit per project and `max_turns` on every headless run.
- [ ] Models are fixed to named deployments. No deployments that upgrade automatically.
- [ ] Agents never connect to the mainframe or touch production data.
- [ ] Every map and knowledge note names the human who checked it.

## War stories

Three stories, and each time something looked complete: a search, an approval, a very big session.

> [!WARNING]
> Don't delete code only because an agent found no callers. Ask someone who knows the system to confirm it.

**The "dead" code that was not dead.** An explorer reported that `QuarterEndAdjustmentHandler` had "no callers" and was "safe to delete". The claim was labelled **Inferred**, so it went to Arjun before anyone acted. Application Insights also showed zero calls in the last 60 days, which looked like clear proof.

But `TypeFactory` created the handler from a name in the `FeatureHandlers` table. And it ran only on the first business day after quarter-end. The 60-day window had missed it by a week.

The rule changed that day. A dead-code claim now needs runtime evidence across a full business cycle. Anything near quarter-end or year-end also needs the knowledge holder's approval.

**The golden master nobody read.** At SwiftLaunch, Amit approved the 40 email snapshots for `waitlist-notifier` with one click. One of them showed that users who had unsubscribed still got "a spot has opened" emails. That was a real bug, and the snapshot now recorded it as approved behaviour.

The Node upgrade kept it exactly, and a customer complained a week later. Pooja's fix was a change in process, not in code. Approving a golden master is a review, not a click.

Every approval PR now needs a second reader. Every surprise goes into a short quirks list with a "keep or fix" decision.

**The million-token session.** An engineer who was new to the batch scheduler loaded the whole `ApexCore.Batch` folder into one session "so it knows everything". Then they asked questions for an afternoon.

- The gateway's limit per user slowed them down twice.
- Seema's cost report (showback) marked the day as the most expensive session of the month.
- The answers were also *worse* than the answers from the explorer-based map, which gave its sources.

The fix was a 20-minute session with a colleague on how to choose context. The onboarding lesson also got a new line: "the index first, explorers second, whole folders never."

## Interview corner

These questions cover huge repos and risky changes. Explain what you check before the agent edits anything.

**Q: The context window is a million tokens. Why not just give the agent the whole repo?**
It does not fit: a repo of 2 million lines is about 20 million tokens. You also pay for the context at every turn. And hiding the important files among unimportant ones makes the answers worse. Choose instead: an index, explorer subagents, path-scoped rules and deny rules on generated code. More in [Tier 1](#agentic-interview-tier1).

**Q: What's a characterisation test, and why write one before an agent changes legacy code?**
It records what the code does today, not what it should do. It gives the agent a check that can say no. It turns "did anything change?" into a clear pass or fail. Bugs are recorded too, on purpose, and fixed later as separate, approved changes. See [Tier 2](#agentic-interview-tier2) for questions on test strategy.

**Q: How would you move a .NET Framework 4.8 service to modern .NET with agents?**
Use the strangler fig, one seam at a time:

1. SDK-style project first.
2. Characterisation tests on `net48`.
3. Build for both versions.
4. Run the same golden master on both.
5. Put the new service behind a routing facade.
6. Shadow run, then parallel run.
7. Move traffic by percentage.

Use fixed checks on every batch, and stop at the first failure. The full architecture-review version is in [Tier 3, Q58](#agentic-interview-tier3).

**Q: Would you let an agent rewrite COBOL?**
Not as a prompt. Agents are excellent at explaining COBOL, reading copybooks, mapping JCL job flows and drafting test data. A rewrite must copy the decimal cutting and rounding, the EBCDIC sort order, and behaviour set by compiler options and JCL. Only months of parallel runs can prove it. Use agents to explain, let experts make changes, and pay for a rewrite as a full programme.

**Q: The two people who understand the batch retire in three years. What do you do this quarter?**
Start knowledge-capture sessions now. The agent reads and writes the questions, and the experts answer. The agent then writes decision-archaeology notes, glossary entries and a named test for each answer. Give the experts real hours and visible credit. [Chapter 10](#agentic-change-roi) covers the people side of adopting agents.

## Check your understanding

**1.** Why are an agent's mistakes on legacy code more dangerous than on greenfield code?

<details><summary>Answer</summary>

On new code, mistakes are usually easy to notice: the build breaks or a test fails. On old code with few tests, they are silent. Karan's PR passed 140 tests at 11% coverage, while it changed 1,912 fees.

</details>

**2.** A golden master test passes after a migration. What exactly has it proved?

<details><summary>Answer</summary>

It proves that the outputs for the tested inputs did not change. It does not prove that they are correct. It says nothing about other inputs.

</details>

**3.** What happens if an agent "fixes" a bug it finds during a .NET Framework to .NET 10 migration?

<details><summary>Answer</summary>

The differential test fails. Even if someone approves the file again, a business change has entered without business approval. It is mixed into a migration that nobody will review as a change in behaviour. Bugs go in the quirks register and are fixed separately.

</details>

**4.** Which would you choose for converting 146 project files to SDK-style: 146 agent sessions, or one agent-written codemod plus agent sessions for the leftovers?

<details><summary>Answer</summary>

The codemod plus the leftovers. You review the codemod once, and it behaves the same way every time. The agent handles only the 10–20% that needs judgement.

</details>

**5.** An explorer says a handler has no callers, and 60 days of telemetry agree. Can you delete it?

<details><summary>Answer</summary>

Not yet. Factories that use reflection, and quarter-end or year-end jobs, can hide callers from a text search and from a 60-day window. You need runtime evidence across a full business cycle. Near period-ends, you also need the knowledge holder's approval.

</details>

## Key takeaways

- **Legacy is where agents help most and fail most.** They read and follow code very well. But without tests their mistakes are silent, and without history their confidence is not justified.
- **Understanding comes first:** maps, call graphs, data-flow notes and, most of all, a business glossary. Check every map with file references, confidence labels, runtime evidence and a knowledge holder.
- **Record behaviour before you change it.** Characterisation tests and golden masters give the agent feedback. Prove that they can fail. Never fix bugs during a migration.
- **Replace step by step, do not rewrite.** One seam at a time. Build for both versions, run the same golden master on both, and move traffic slowly behind a facade. See [breaking the monolith](#services-breaking-monolith).
- **Agents explain COBOL; humans change COBOL.** COBOL's decimal rules, the EBCDIC sort order and behaviour outside the source make agent rewrites risky.
- **A 1M-token window still needs careful choice:** explorer subagents, path-scoped rules, nested `CLAUDE.md` files, `claudeMdExcludes`, an index and deny rules on noise.
- **Migration programmes are batches with checks.** Use codemods where a rule exists, and the agent for the rest. Do one project per PR. Stop at the first failure. Keep a ledger for every batch.
- **Pair agents with the people who have the knowledge.** Their time is what really limits you, and their names belong on the documents.

## Next steps

- [Chapter 12 · Evaluating agents and measuring quality](#agentic-evals)
- [The SwiftLaunch and ApexBank story](#agentic-story)

## Sources

- Microsoft Learn: [Migrate to the new Foundry Agent Service](https://learn.microsoft.com/azure/foundry/agents/how-to/migrate)
- Claude Code docs, https://code.claude.com/docs: memory and `CLAUDE.md` (imports, rules, nested files), settings and permissions, subagents, skills, hooks, plan mode, and the Microsoft Foundry provider setup.
- Claude Agent SDK overview and Python reference, https://platform.claude.com/docs
- Microsoft Learn, Azure Architecture Center: *Strangler Fig pattern*, https://learn.microsoft.com/azure/architecture/patterns/strangler-fig
- Microsoft Learn: *Port from .NET Framework to .NET*, https://learn.microsoft.com/dotnet/core/porting/
- .NET and .NET Core support policy, https://dotnet.microsoft.com/platform/support/policy/dotnet-core
- Microsoft Learn: Azure API Management policy reference (including `send-one-way-request`), https://learn.microsoft.com/azure/api-management/
- Microsoft Learn: Azure Container Apps, https://learn.microsoft.com/azure/container-apps/
- Microsoft Learn: `az repos pr` reference, https://learn.microsoft.com/cli/azure/repos/pr
- xUnit.net documentation, https://xunit.net/
- Michael Feathers, *Working Effectively with Legacy Code* (Prentice Hall, 2004): characterisation tests and seams.
- Martin Fowler, "Strangler Fig Application", https://martinfowler.com/bliki/StranglerFigApplication.html
- DORA research, https://dora.dev
- OWASP Top 10 for LLM Applications, https://genai.owasp.org/
