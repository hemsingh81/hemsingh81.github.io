---
title: Chapter 13 · Agents on legacy codebases
track: Agentic SDLC
date: 2026-12-01
summary: How ApexBank's Hemant Arora uses Claude to understand, pin down and modernise a 20-year-old .NET Framework core and its COBOL batch one seam at a time, why comprehension and characterisation tests come before any change, and how SwiftLaunch rescues a service nobody remembers.
---

## In short

Legacy code is where agents help most **and** fail most. They read faster than any human, never get bored tracing a call path, and happily write the tests nobody ever had time for. But they don't know *why* the code is the way it is, and a legacy repo with no tests gives them nothing to check their own work against.

The order that works never changes: **understand first, pin today's behaviour with characterisation tests, change one seam at a time, and verify every step against the old system.** Keep the people who hold the history in the loop, because the most important facts about a 20-year-old system are not in the code.

## The bottleneck

### SwiftLaunch

Tuesday, 4:10 p.m., month 9. Leela posts in the team channel: *"Can waitlists send an SMS when a spot opens? Three customers asked this week."*

Easy, except that waitlist notifications live in `waitlist-notifier`, a two-year-old Node service written in SwiftLaunch's first month by a freelance developer who has long since moved on. Nobody on the current team has opened it in a year. It runs on Node 14, which reached end of life back in April 2023. It has no tests, a hand-rolled scheduler, raw SQL against the `waitlist_entries` table, and a `utils.js` that is 1,100 lines long.

Chirag opens Claude Code and types: *"Upgrade this to the current Node LTS, convert it to TypeScript and add SMS through the new provider."* Twenty minutes later the agent has touched 37 files, the container builds, and the service starts.

Nupur asks one question in review: *"How do we know it still sends the same emails, to the same people, at the same times?"*

Silence. Nobody knows what "the same" was.

That evening Pranav messages you:

> **Pranav:** We've got a two-year-old service nobody remembers. Chirag's agent rewrote half of it in 20 minutes and I have no idea if it still works. How do you do this at the bank, where everything is twenty years old?

### ApexBank

Quarter 2, week 6, 7:55 a.m. Hemant Arora, principal engineer for the core banking estate, opens the overnight reconciliation report from the user-acceptance test (UAT) environment.

ApexBank calculates monthly maintenance fees twice. The COBOL end-of-day (EOD) batch on the mainframe calculates them for the ledger. The .NET Framework 4.8 `ApexCore` service calculates the same fees for online banking, so customers can see what's coming. A reconciliation job compares the two every night. Normally the difference is zero.

Normally the report is one line long, and Hemant reads it before his first coffee has cooled. This morning it runs to 39 pages, and the first line is red.

This morning it's **1,912 accounts, each off by exactly one cent.**

It takes Hemant 40 minutes to find the cause. Two weeks earlier, Sachin Goyal, the Payments team's earliest agent adopter, had asked an agent to "tidy up and modernise `ApexCore.Fees`" as a first step towards moving it to modern .NET. The PR changed 63 files. It built. The 140 existing unit tests passed, but they covered 11% of the project. Two reviewers approved it; one wrote "LGTM, nice clean-up".

Buried in the clean-up, the agent had "simplified" this:

```csharp
return Math.Round(fee * proration, 2, MidpointRounding.AwayFromZero);
```

into this:

```csharp
return Math.Round(fee * proration, 2);
```

In .NET, `Math.Round` on a `decimal` defaults to `MidpointRounding.ToEven`, also called banker's rounding. A fee of 6.125 now rounded to 6.12 instead of 6.13. The COBOL batch, which uses the `ROUNDED` phrase, still rounded halves away from zero. Every account whose fee landed exactly on a half-cent drifted by a cent.

Here's the setup that caught it, and where the two calculations parted ways:

```mermaid
flowchart LR
  acct["Account data<br/>and fee schedules"] --> cobol["COBOL EOD batch<br/>ROUNDED: halves away from zero<br/>6.125 becomes 6.13"]
  acct --> net["ApexCore on .NET Framework 4.8<br/>Math.Round default: to even<br/>6.125 becomes 6.12"]
  cobol -->|"fees for the ledger"| rec{"Nightly reconciliation<br/>difference zero?"}
  net -->|"fees shown online"| rec
  rec -->|"yes"| ok["A normal night"]
  rec -->|"no"| alert["1,912 accounts<br/>each off by one cent"]
```

No customer was affected, because UAT reconciliation caught it. But at the weekly steering meeting Girish asks the obvious question: *"If an agent can't be trusted with a rounding call, why are we paying for it?"* Rekha adds a sharper one: *"And how would we have known if that reconciliation job didn't exist?"*

Hemant's answer becomes the plan for this chapter:

> *"The agent didn't fail at rounding. We failed at legacy. We let it change code nobody had pinned down, in a module nobody had mapped, without the people who know why the code is weird."*

Here's the estate he's responsible for:

| Part | Size | Age | Tests | Who understands it |
|---|---|---|---|---|
| `ApexCore` .NET Framework 4.8 solution | 146 projects, about 2.1 million lines of C# | Oldest code about 20 years | About 11% line coverage, mostly happy paths | Hemant, two senior engineers and some fading memories |
| WCF and ASMX services around it | 38 services | 12–18 years | Almost none | The integration team, partly |
| COBOL EOD batch | About 900 programs, 2,400 copybooks, 310 JCL jobs | Up to 30 years | "Run last night's data and compare the totals" | Two mainframe specialists, both a few years from retirement |
| SQL Server stored procedures | About 1,700 | 5–20 years | None | The DBAs, partly |

And there's a deadline. The infrastructure team will retire the Windows Server VMs that host the oldest `ApexCore` services within 18 months. The fee engine has to move to modern .NET on Azure Container Apps before then, without a single cent going astray.

## How the agentic solution works

### Why legacy is where agents help most and fail most

Think of an agent on a legacy codebase as a brilliant temporary accountant on their first day. They have a photographic memory and can read every ledger in the building by lunchtime. But nobody has told them that account 7710 is where a former finance director parked suspense items, or that the March figures are always restated in April. They will produce a beautifully formatted report that is confidently wrong in exactly the places that matter.

| Where agents help most | Where agents fail most |
|---|---|
| **Reading at speed.** An explorer subagent can read 200 files and summarise the call paths in minutes. | **Sheer volume.** 2.1 million lines of C# is roughly 20 million tokens. A 1M-token window holds about a twentieth of it. |
| **Tireless tracing.** "Find every caller of `PostFee`, including through interfaces" is boring for humans and easy for agents. | **No feedback loop.** With 11% coverage, "the build passed" proves almost nothing. The agent can't tell it broke something. |
| **Writing the missing tests.** Characterisation tests are repetitive, which is exactly what agents are good at. | **Tribal knowledge.** "X9 products are student accounts from an acquired bank" is not written in any file. |
| **Documentation nobody had time for.** Maps, glossaries and data-flow notes. | **Old frameworks.** WCF, ASMX, Web Forms, .NET Remoting and COBOL are thinner in training data than modern stacks, and agents drift towards modern idioms. |
| **Mechanical migrations.** The same change across 146 projects. | **Invisible wiring.** Reflection, XML-configured dependency injection, stored procedures and config-driven dispatch don't show up in a text search. |
| **Patience with ugly code.** No sighing at a 4,000-line class. | **Every quirk might be load-bearing.** In legacy code, today's behaviour *is* the spec. Someone downstream depends on that odd rounding. |

> **Aha!** On greenfield code, an agent's mistakes are usually loud: the build breaks or a test fails. On legacy code without tests, its mistakes are **silent**. Your first job on any legacy system is to make mistakes loud again.

**In plain English:** an agent is a very fast reader with no memory of your company. Legacy code rewards fast reading and punishes missing memory, so you get both extremes in the same afternoon.

**A real-life worked example.** Replay Sachin's `ApexCore.Fees` PR against the table above:

| Row of the table | What it meant in the PR |
|---|---|
| **Reading at speed** | The agent read the whole fees project and produced a tidy 63-file diff before lunch. |
| **No feedback loop** | 140 tests, 11% coverage, and not one of them fed in a fee that lands on a half-cent. All green. |
| **Tribal knowledge** | Nobody had written down that the rounding call exists to agree with the COBOL `ROUNDED` phrase. |
| **Old frameworks, modern idioms** | `Math.Round(x, 2)` is what most modern samples show, so the explicit `MidpointRounding.AwayFromZero` looked like noise. |
| **Load-bearing quirk** | 1,912 accounts, each a cent out, caught only because a reconciliation job happened to exist. |

Every strength made the change faster. Every weakness let it through silently.

> **Boundary check:** this table describes your repo and your organisation, not the model. A stronger model shrinks the "old frameworks" row. It does nothing for "no feedback loop" or "tribal knowledge": only tests and written-down knowledge fix those, and no model upgrade will write them for you unasked.

**Edge cases and exceptions:**

- **Old code with good tests.** Some money engines were written by careful teams and have excellent coverage. There the agent behaves almost as it does on greenfield code. Prove the tests can fail, then go straight to Step 3.
- **Young code that is already legacy.** `waitlist-notifier` is two years old. "Legacy" means no tests and no one who remembers, not a birth date. Use the same loop.

> **Mini-challenge:** three proposals land on Hemant's desk: (a) switch to a model with better COBOL knowledge; (b) write characterisation tests for `ApexCore.Fees` with half-cent rows; (c) add a glossary entry for X9 products. Which rows of the table does each one fix, and which would have *caught* Sachin's rounding change?

<details><summary>Answer</summary>

(a) only touches "old frameworks". (b) fixes "no feedback loop" and turns "every quirk might be load-bearing" from a fear into a red test. (c) fixes "tribal knowledge" for one term. Only (b) would have caught the change: the glossary helps the agent avoid the mistake, but only a test catches it when the agent makes it anyway.

</details>

### The legacy loop: comprehend, pin, change, verify

Every piece of legacy work at ApexBank now follows the same loop. It's slower to start than "just ask the agent", and much faster to finish.

```mermaid
flowchart LR
  A["1 · Comprehend<br/>maps, call graphs, glossary"] --> B["2 · Verify the map<br/>knowledge holder and runtime evidence"]
  B --> C["3 · Pin behaviour<br/>characterisation tests"]
  C --> D["4 · Change one seam<br/>small, reversible PR"]
  D --> E["5 · Verify<br/>golden master and parallel run"]
  E -->|"next seam"| A
  E -.->|"mismatch"| C
```

The human-in-the-loop (HITL) boundaries sit at the points where a wrong answer would spread:

| Step | The agent does | A human decides | Why the boundary sits here |
|---|---|---|---|
| **Comprehend** | Reads, traces, drafts maps, call graphs and the glossary | The module's knowledge holder reviews every business-rule claim | The map becomes context for every later session. A wrong map poisons everything downstream. |
| **Pin** | Proposes the test matrix, builds seams, writes the tests | A human approves the matrix and the first golden master, and classifies each quirk as "keep" or "bug" | Only someone with business context can say whether a quirk is a bug or a promise to customers. |
| **Change** | Edits one seam inside a scoped set of paths | A human reviews the PR; the change-advisory board (CAB) approves production releases | Regulated changes need an accountable person, and auditors test for one. |
| **Verify** | Runs the tests on both runtimes, compares outputs, summarises differences | A human signs off parallel-run results before cut-over | Sign-off is a control. It can't be delegated to the thing being controlled. |

**In plain English:** before you change old code, find out what it does, write that down as tests, change a small piece, and check that nothing else moved. Then do it again for the next piece.

**The everyday analogy:** restoring a listed Victorian house. A surveyor maps it first. You photograph every room before the builders arrive. You renovate one room at a time, and the inspector signs off each room before the next one starts. Where the analogy breaks: a surveyor can find a load-bearing wall by tapping it. In code, a load-bearing rounding call looks exactly like a cosmetic one, and only a test tells them apart.

**A real-life worked example.** Here is Sachin's fees "tidy-up" re-run through the loop a month later (durations illustrative):

| Step | What happened | Time |
|---|---|---|
| **Comprehend** | `/map-module ApexCore.Fees` produces a map that cites the rounding call by file and line and links it to the COBOL `ROUNDED` phrase | Half a day |
| **Verify the map** | Hemant confirms the rounding claim; a mainframe specialist confirms the batch rounds halves away from zero | 45 minutes |
| **Pin** | A 432-row golden master, including fees that land on a half-cent, is approved | Two days |
| **Change** | The same tidy-up, now one small PR. The agent drops `MidpointRounding.AwayFromZero` again, and the suite goes red within seconds | An hour |
| **Verify** | With the rounding restored, `net48` and `net10.0` outputs match and the nightly reconciliation stays at zero | Overnight |

Same agent, same mistake. The difference is where it was caught: a red test at a desk, instead of 1,912 accounts in UAT.

> **Boundary check:** the loop makes mistakes loud; it doesn't make them impossible, and it only protects behaviour your matrix covers. It is also deliberately slow to start. For a one-line fix in a module that already has strong tests, run those tests and move on: the full loop is for code nobody has pinned down.

**Edge cases and exceptions:**

- **The map goes stale mid-loop.** Another team merges into the module between Comprehend and Change. Record the commit each map was built from, and re-check the map whenever the module has moved on.
- **Verify fails against an approved golden master.** That's the dotted arrow back to Pin. Either the change altered behaviour (fix the change) or you found a quirk nobody pinned (add a named test). Never re-approve the file just to get green without a quirks-register entry.
- **A production incident in unmapped code.** It can't wait a week. Make the smallest fix with a human pair, add one characterisation test for exactly the failing path, and schedule the full map for afterwards.

> **Mini-challenge:** Sachin argues: "Verifying the map is a waste of Hemant's time. The characterisation tests will catch any wrong claim anyway." Is he right?

<details><summary>Answer</summary>

No. Characterisation tests only pin behaviour someone thought to put in the input matrix, and the matrix is built from the map. If the map misses X9 products, the matrix has no X9 rows, and the half-fee promise is never pinned. Verifying the map is how you find the branches the tests must cover.

</details>

### Step 1: comprehension comes before any change

**In plain English:** before you change something, find out what it is. A comprehension pack is a written, checked explanation of one module, so the agent and the next human both start from facts instead of guesses.

**The everyday analogy:** a surgeon reads the scans before the first incision. Nobody operates on the strength of "the appendix is usually on the right". Where the analogy breaks: a scan is a measurement, but an agent's map is an interpretation. It's closer to a colleague's handwritten notes than an X-ray, which is why the next section is all about checking it.

The cheapest legacy bug is the one you never write because you understood the code first. At ApexBank, no agent changes a module until a **comprehension pack** for that module exists and has been reviewed. It has five parts:

1. **A code map.** Projects, entry points (WCF endpoints, ASMX methods, scheduled tasks), the key classes, and how they're wired: `web.config`, the dependency-injection container's XML file, reflection-based factories.
2. **A call graph.** From each entry point down to the data, at the level of methods that matter. Not every getter.
3. **Data-flow notes.** Which tables, stored procedures, files and queues the module reads and writes, and in what order.
4. **A glossary of business terms.** "EOD", "ADB" (average daily balance), "waiver threshold", "day-count convention", "X9 product". This is the single most valuable artefact, because it's what every later prompt needs and what no file contains.
5. **Quirks and open questions.** Everything that looks odd, with a citation, and the name of the role who might know.

The work happens in **plan mode**, Claude Code's read-only mode. In plan mode Claude can read, search and propose, but it can't edit files or run commands that change anything. You enter it with Shift+Tab in an interactive session or `--permission-mode plan` on the command line. For legacy comprehension it's exactly the right posture: all looking, no touching.

Here's how Hemant ran the first "explain this module" session on `ApexCore.Fees`:

```mermaid
sequenceDiagram
  participant H as Hemant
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

The `/map-module` skill and the explorer subagent are in the blueprint below. The explorers matter because each one reads hundreds of files in **its own** context window and returns a one-page summary. The main session stays small and focused.

**A real-life worked example.** What came back from that first session on `ApexCore.Fees` (counts illustrative, apart from the 14 questions):

| Part of the map | What it found |
|---|---|
| **Entry points** | 6: three WCF operations, two public classes used by other projects, one scheduled task |
| **Callers** | 23, of which 4 were registered by type name in `config/container.xml`, where a text search for the class name finds nothing |
| **Business rules** | 11 claims: 1 Confirmed, 7 Read, 3 Inferred |
| **Open questions** | 14. Hemant answered 9; 5 went to the mainframe team |

Two of the three Inferred claims were wrong. One said dormant accounts paid a reduced fee; the code returns zero for status `D` before the fee is even looked at. That is exactly why Inferred claims are listed last, for the reviewer to check first.

> **Boundary check:** a comprehension pack describes the code at one commit. It can't see data that changes behaviour (a handler name in a table), configuration that differs per environment, or callers in other repos. Budget roughly a day of agent time and an hour of expert time per module, and skip modules you'll delete within a quarter.

**Edge cases and exceptions:**

- **A module too big for one session.** Split the work by entry point, give each explorer one entry point, and stitch the summaries together. Don't ask one session to "map everything".
- **Branches switched by data.** A feature flag in a database table makes a branch live in one region and dead in another. Mark it "depends on data", name the table, and ask for a query against UAT.

#### How to verify an agent-generated map

The most dangerous thing an agent produces on legacy code is a fluent, well-formatted map that is 90% right. People trust it *because* it's well formatted. So every map at ApexBank goes through five checks:

| Check | What it means | Catches |
|---|---|---|
| **Citations** | Every claim carries a `file:line` reference. A claim with no citation is a guess and gets deleted. | Invented methods, misremembered names |
| **Confidence labels** | Each claim is marked **Confirmed** (proven by a test or runtime evidence), **Read** (seen in code) or **Inferred** (reasoned, not seen). | Inferences dressed up as facts |
| **Knowledge-holder review** | Hemant reads 100% of business-rule claims and samples the structural ones. | Missing tribal knowledge |
| **Runtime evidence** | Application Insights dependency data, IIS logs or SQL Server traces show what actually runs. The static map must agree with the runtime map. | "Dead" code that is called by reflection; "live" code nobody calls |
| **Prove it** | For any important claim, ask the agent to write a tiny test that demonstrates it. If the test fails, the map was wrong. | Plausible but false behaviour claims |

One more trick works surprisingly well: an **adversarial second pass**. Start a fresh session with no shared context, give it the map and the code, and ask: *"Find the three claims in this map most likely to be wrong, and show evidence."* A second reader without the first reader's assumptions catches what the first one anchored on.

> **Watch out!** "This class has no callers, it's dead code" is the single most dangerous sentence an agent says about legacy .NET. A text search won't see `Type.GetType(configValue)` in a factory, a type name in an XML file, or a stored procedure that's called from a report server. Never delete on a static claim alone. Require runtime evidence covering at least one full business cycle (month-end, quarter-end), and longer for year-end code.

> **Try this yourself:** pick a module you think you know well. In plan mode, ask Claude: *"Explain this module to a new joiner. Give a file and line citation for every claim, and label each claim Confirmed, Read or Inferred."* Then check the Inferred claims yourself. Count how many are wrong. That number is why the labels exist.

> **Mini-challenge:** a map contains this claim: *"`LegacyStatementExporter` has no callers. Label: Read. Evidence: a search for the class name returned zero results."* Which of the five checks fails first, and what label should the claim carry?

<details><summary>Answer</summary>

The citation check fails first. "Zero search results" is not a `file:line`; it's the absence of evidence, and a text search can't see `Type.GetType` or a type name in `config/container.xml`. The honest label is **Inferred**. Before anyone deletes it, it needs runtime evidence across a full business cycle.

</details>

#### The glossary is the most valuable artefact

Comprehension sessions kept surfacing the same thing: the code was readable, but the **words** weren't. Here's a slice of the glossary that came out of the first three weeks:

| Term | Meaning | Where it shows up | Source |
|---|---|---|---|
| **EOD** | End of day: the nightly batch window when interest and fees post | COBOL job names, `ApexCore.Batch` | Read, confirmed by the mainframe team |
| **ADB** | Average daily balance over the statement cycle | `Account.AverageDailyBalance` | Read |
| **Waiver threshold** | ADB at or above which the monthly fee is waived | Fee schedule table | Read, confirmed by a test |
| **X9 product** | Student accounts migrated from a bank ApexBank acquired; the acquisition contract promised half fees for the life of the account | `FeeCalculator`, product codes starting `X9` | **Only known by a mainframe specialist.** Now written down. |
| **Day-count convention** | Whether daily interest divides by 360 or 365; differs by product | COBOL working storage, `InterestCalculator` | Read in both, confirmed by the mainframe team |

The glossary lives in `docs/glossary.md` and is imported into `CLAUDE.md` with `@docs/glossary.md`, so every session starts knowing the words. When Sachin's agent cleaned up `FeeCalculator`, it had no idea that the odd-looking rounding was a promise to keep two systems in step. With the glossary and a path-scoped rule in place, it would have.

### Step 2: characterisation tests before any change

A **characterisation test** is a test that records what the code does *today*, not what it *should* do. Michael Feathers named the idea in *Working Effectively with Legacy Code*. A close cousin is the **golden master** (also called approval testing): run the code over a large, fixed set of inputs, save all the outputs to an "approved" file, and fail any future run whose outputs differ.

That might sound backwards. You're deliberately pinning bugs in place! But during a migration, that's exactly what you want. A characterisation test turns "did anything change?" from a matter of opinion into a red or green light. And it gives the agent the one thing legacy code lacked: **a feedback loop that can say no.**

**The everyday analogy:** before a removal firm packs your house, they photograph every room and note every scratch on the furniture. The scratches aren't good. The point is that nobody can argue afterwards about what changed in transit. Where the analogy breaks: a photograph captures everything in the frame, but a characterisation test captures only the inputs you chose. A room you didn't photograph isn't protected at all.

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
- Lists every branch in a method and the inputs that reach each one.
- Builds an input matrix that hits boundaries: zero, negative, exactly on a threshold, one cent either side, values that land on a half-cent, month-end dates, 29 February.
- Writes the repetitive harness code and the serialisation of outputs.
- Suggests **seams**: places where you can swap a dependency in a test without changing behaviour.

**What humans decide:**
- Whether the matrix covers the cases that matter to the business. The agent doesn't know that X9 accounts exist unless the glossary told it.
- Whether to approve the first golden master. Approving it is a statement: "this is what the system does today, and we accept it as the baseline."
- How to classify each quirk the tests reveal.

#### Seams in .NET Framework code

Old .NET code often reaches straight for its dependencies: `DateTime.Now`, `HttpContext.Current`, `ConfigurationManager.AppSettings`, static singletons, and `new SqlConnection(...)` in the middle of business logic. You can't test that without a seam. The classic, low-risk techniques are:

- **Parameterise the constructor.** Add a constructor overload that accepts the dependency (an `IClock`, an `IFeeScheduleRepository`), and have the old constructor call it with the real implementation. Existing callers don't change.
- **Extract and override.** Move the awkward call into a `protected virtual` method, and override it in a test subclass.
- **Wrap the static.** Put a thin interface around `ConfigurationManager` or `HttpContext` and inject it.

ApexBank's rule: **seam changes are separate, minimal commits, reviewed by a human before any test depends on them.** A seam that accidentally changes behaviour would be pinned by the very tests meant to catch it.

#### Where the inputs come from

| Source | Good for | Rule at ApexBank |
|---|---|---|
| **A hand-built boundary matrix** | Thresholds, rounding midpoints, dates, nulls | The agent proposes it, a human approves it |
| **Synthetic, production-shaped data** | Realistic combinations of products and statuses | Generated from the glossary and schema, never copied from production |
| **Masked extracts** | Coverage of real-world oddities | Only through the bank's existing test-data masking process, never pasted into a prompt |
| **Recorded traffic in a test environment** | Request and response pairs for services | Captured in UAT, reviewed for personal data before it becomes a fixture |

> **Watch out!** Characterisation tests that can't fail are worse than none, because they give false confidence. Before you trust a new suite, prove it can catch a change. Run a mutation-testing tool such as Stryker.NET if it supports your project type (check its .NET Framework support), or on a throwaway branch change one constant by hand and confirm the suite goes red.

#### The quirks register

Every quirk the tests reveal goes into a register with one of three labels:

- **Keep.** It's intended or relied on. Pin it with a named test, such as `X9_products_pay_half_fee`, and add it to the glossary.
- **Bug, fix later.** It's wrong, but fixing it is a business change. Pin it now, and raise a separate, labelled change with business sign-off. **Never fix bugs during a refactoring or migration.**
- **Unknown.** Ask the knowledge holder. Pin it in the meantime.

> **Aha!** In legacy work, "the test passes" means "the behaviour didn't change", not "the behaviour is right". That's exactly what you want while you're moving code. Fixing behaviour is a separate, deliberate decision with its own owner.

#### A worked example: six rows of the fees golden master

The suite in the blueprint runs 432 combinations through `MonthlyMaintenanceFee` with an as-of date of 29 February 2024 and a waiver threshold of 1,500.00. Six of its rows, worked by hand from the code:

| Product | Status | Average daily balance | Base fee | Opened | Today's output | Why |
|---|---|---|---|---|---|---|
| CHK1 | A | 1,499.99 | 12.25 | Years ago | 12.25 | One cent under the threshold: full fee |
| CHK1 | A | 1,500.00 | 12.25 | Years ago | 0.00 | The check is `>=`, so exactly at the threshold is waived |
| X9ST | A | 1,499.99 | 12.25 | Years ago | 6.13 | Half of 12.25 is 6.125, rounded away from zero |
| X9ST | D | 0 | 12.25 | Years ago | 0.00 | Dormant returns zero before anything else runs |
| SAV2 | A | 0 | 12.00 | 15 February | 6.21 | 15 of 29 days: 12.00 × 15 ÷ 29 = 6.2069 |
| CHK1 | A | 0 | 0.05 | 29 February | 0.00 | 0.05 × 1 ÷ 29 is about 0.0017: a fee that rounds to nothing |

The last row is a quirk worth a decision. Is a fee that rounds to zero on the account's first day intended, or a bug? It goes in the register as **Unknown** until the fees product owner says.

> **Boundary check:** a golden master proves "same as before", never "correct". It's only as good as its input matrix: random inputs almost never land on a half-cent, which is why the matrix names those values on purpose. And it pins bugs, so every approval is a business statement, not a formality.

**Edge cases and exceptions:**

- **Non-deterministic output.** Timestamps, GUIDs, `Dictionary` ordering and `DateTime.Now` make a golden master fail on every run. Inject a clock, sort collections and scrub generated IDs before comparing.
- **Culture and line endings.** "6,13" on a machine set to a European culture, or `\r\n` on Windows against `\n` on Linux. Format with `CultureInfo.InvariantCulture` and normalise line endings, as the example test does.

> **Mini-challenge:** Sachin's "simplified" rounding call meets this 432-row golden master. How many rows go red, and why so few?

<details><summary>Answer</summary>

Four. Only X9 rows for active customers below the threshold, opened before the month started, hit an exact half-cent: 12.25 halves to 6.125 and 0.05 halves to 0.025, each with two qualifying balances. Banker's rounding gives 6.12 and 0.02 where the batch gives 6.13 and 0.03. Every other row either isn't a midpoint or is zeroed first. That's why the matrix names half-cent values on purpose: random data would almost never find them.

</details>

### Step 3: strangler-fig modernisation, from .NET Framework 4.8 to modern .NET

The **strangler fig** is a vine that grows around a host tree until it can stand on its own. The pattern borrows the idea: build the new system around the edges of the old one, move traffic across one piece at a time, and let the old system shrink until you can switch it off. You never do a "big bang" rewrite. If you haven't met the pattern yet, the [Services chapter on breaking the monolith](#services-breaking-monolith) walks through it step by step.

Agents make the strangler fig *faster*, but they don't change its golden rule: **one seam at a time, and every step reversible.**

**In plain English:** you don't replace the old system in one go. You put a switch in front of it, build the new version of one small piece, send a little traffic to the new piece, and keep increasing it while checking the answers match. If anything looks wrong, you flip the switch back.

> 🔗 **Deep dive:** the pattern itself, with its boundaries and the alternatives for code you can't intercept, is in [Design Patterns · Strangler fig](#dp-strangler-acl/h-pattern-strangler-fig) and the comparison table [strangler fig vs branch by abstraction vs anti-corruption layer](#dp-cheatsheet/h-strangler-fig-vs-branch-by-abstraction-vs-anti-corruption-layer). Here we only cover what agents change about it.

**Which runtime to target?** Pick the current long-term support (LTS) release. At the time of writing that's .NET 10. .NET 8, the LTS many teams moved to first, reached end of support in November 2026. Always check Microsoft's .NET support policy page before you commit a programme to a version.

For each seam, Hemant's team runs the same seven steps:

1. **Convert the project file to SDK-style, still targeting `net48`.** Old `.csproj` files list every source file by hand; SDK-style files are short and modern. Nothing about runtime behaviour changes, and the diff is easy to review. Agents are very good at this step.
2. **Pin behaviour on `net48`** with the characterisation tests from Step 2.
3. **Multi-target the library** with `<TargetFrameworks>net48;net10.0</TargetFrameworks>` (or `netstandard2.0` for libraries shared with older consumers). Wherever an API is missing on modern .NET, wrap it behind an adapter or an `#if NET48` block, and list it in a migration-notes file.
4. **Run the same golden master on both runtimes.** This is **differential testing**: the old runtime is the oracle for the new one. If the `net10.0` output differs from the `net48` output by a single character, you've found a behaviour change before it reached production.
5. **Host the new path** as an ASP.NET Core service on Azure Container Apps, behind a facade that can route one operation at a time. At ApexBank the facade is Azure API Management, which already fronts the core services. A YARP reverse proxy in front of IIS is another common choice.
6. **Shadow, then parallel run.** For read-only operations, APIM's `send-one-way-request` policy can fire a copy of each request to a comparator without waiting for it. The comparator calls the new service and logs any difference. Never shadow operations that write money.
7. **Cut over by percentage, keep the old path warm, then retire it.** Rollback is a routing change, not a redeploy.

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

**Choosing the first seam.** Hemant scored candidate seams on four things and picked the one that was high-value, low-risk and easy to compare:

| Candidate | Writes money? | Coupling | Easy to compare? | Verdict |
|---|---|---|---|---|
| Fee **quote** (what will I be charged?) | No | Low: reads schedules and account data | Yes: same inputs, same number | **First** |
| Fee **posting** (charge the account) | Yes | High: ledger, EOD batch | Only via reconciliation | Later, after quotes are proven |
| Statement rendering | No | Medium: templates, fonts, PDFs | Hard: visual diffs | Later |
| Interest accrual | Yes | Very high: COBOL batch owns it | Only via parallel runs | Not in this programme |

**Microsoft's own tooling helps too.** For ASP.NET apps there are the System.Web adapters for incremental migration, CoreWCF is a community-supported project for hosting WCF-style services on modern .NET, and Microsoft's upgrade tooling has been changing quickly (the .NET Upgrade Assistant and its successors). Check the current Microsoft Learn porting guidance before you choose. Agents work well alongside these tools: the tool does the mechanical conversion, and the agent handles the build errors and odd cases that are left.

> **Enterprise tip:** Treat a difference between the `net48` and `net10.0` outputs as a gift, not a failure. Each one is a behaviour change you found in a test run instead of a customer complaint. Common culprits are culture-sensitive string formatting and parsing, floating-point formatting, default encodings, and APIs whose defaults changed between frameworks.

**A real-life worked example.** How the fee-quote seam actually moved (durations and percentages illustrative):

| Phase | Routing in APIM | What happened |
|---|---|---|
| **Shadow, two weeks** | 100% to IIS; a copy of every quote to the comparator | 37 differences on day one, all one cause: the IIS app pool ran with a US culture and the container with the invariant culture, so a date in the response text was formatted differently. Fixed with explicit invariant formatting on both sides. Zero differences for the next 12 days. |
| **1%, one week** | 1% of accounts to Container Apps | Latency and error rate within the old path's range |
| **10%, two weeks** | 10% of accounts | Still no differences in the shadow log |
| **50%, then 100%** | Half, then all | IIS kept warm for a month, then switched off |

Rollback at any point was one APIM policy change, applied in minutes. Nobody had to redeploy anything.

> **Boundary check:** a strangler fig needs a place to intercept calls. Fee quotes have one, the APIM facade. Logic called in-process from 40 other classes doesn't; there you need branch by abstraction inside the code first. And running two systems costs money and attention for months: if you can't fund both, you can't strangle safely.

**Edge cases and exceptions:**

- **Writes can't be shadowed.** Firing a copy of a fee posting would charge the customer twice. For writes, use a parallel run that computes but doesn't commit, then reconcile, or switch over per account with the old path as fallback.
- **One customer, two implementations.** If APIM picks the path at random per request, a refreshing customer can flip between old and new answers. Route by a stable key, such as a hash of the account number, so each account sees one implementation.
- **Platform differences in the container.** Linux base images differ from Windows in time-zone IDs, fonts and globalisation settings, and some images run .NET in globalisation-invariant mode. Pin the base image and include time-zone and culture cases in the golden master.

> **Mini-challenge:** during the 10% phase, a customer phones in: "I refreshed the fee preview and it said 6.13, then 6.12, then 6.13." Apart from the rounding bug itself, what's wrong with the routing?

<details><summary>Answer</summary>

It's routing per request, not per account, so one customer bounces between the two implementations. Route by a stable account key so any difference is consistent, contained and traceable to one path.

</details>

### Step 4: COBOL batch, where agents explain and humans change

ApexBank's mainframe never talks to an agent. The mainframe team already exports COBOL source, copybooks and JCL into a read-only mirror repo in Azure Repos, so that's what Claude reads. Compiles, test jobs and production changes stay on the mainframe, with the team's existing tools and change process. This chapter makes no claims about mainframe tooling, and neither should your agents.

**In plain English:** the agent reads a copy of the mainframe code and explains it to people. It never changes the real thing, because the mainframe has its own experts, tools and change process, and COBOL's maths is easy to get subtly wrong.

**The everyday analogy:** a court interpreter. They translate every word of the testimony faithfully, and they're invaluable. But they never answer for the witness, and they never rewrite the statement into what they think the witness meant. Where the analogy breaks: an interpreter can ask the witness to repeat a word. An agent can't ask the compiler which options it was built with; it can only say "I can't see this", which is why the rule file makes it list what it can't see.

Here's where the line between explaining and changing sits:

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

A quick vocabulary check, because these words will appear in every session:

- **COBOL program:** the business logic, organised into named paragraphs that call each other with `PERFORM`.
- **Copybook:** a shared record layout, like a C# class definition for a fixed-width file record, included into many programs.
- **JCL (Job Control Language):** the script that runs programs as job steps and wires their input and output files (datasets) together.
- **`PIC` clause:** a field's picture: its type, length and implied decimal places. `PIC S9(11)V99` is a signed number with 11 digits before an implied decimal point and 2 after.
- **`COMP-3`:** packed decimal, two digits per byte with the sign in the last half-byte. Compact and exact, and unreadable if you open the file as text.

#### What agents do well with COBOL

- **Explain a program paragraph by paragraph**, following `PERFORM` chains and naming what each paragraph is for.
- **Decode copybooks** into readable tables: field, type, length, decimals, meaning, and every `REDEFINES` and 88-level condition name.
- **Read JCL** and draw the job stream: which programs run in which steps, which datasets flow between them, and where a non-zero condition code stops the job.
- **Build a data dictionary and glossary**, and keep it in step with the .NET side.
- **Run impact analysis:** "Which programs read `AAR-RATE-BPS`, and which write it?"
- **Draft synthetic test records** that match a copybook layout, as a readable spec, for the mainframe team to turn into real test datasets with their own utilities.

Here's a fictional copybook and paragraph from the accrual job:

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

A good agent explanation of that paragraph doesn't just translate it. It flags what it **can't** see: *"`WS-DAYS-IN-YEAR` is set elsewhere. It may be 360 or 365 depending on the product (a day-count convention). The precision of the intermediate result depends on the compiler's rules and options, which are not in this repo. `ROUNDED` applies only to the final store. Ask the mainframe team to confirm both."* That's the behaviour you want, and the COBOL rule file in the blueprint asks for it explicitly.

**A real-life worked example.** Take one record through `2100-CALC-ACCRUAL`: a balance of 10,000.00, a rate of 250 basis points, an active account. The program computes 10,000.00 × 250 ÷ 10,000 ÷ days in year, and stores it in a field with six decimal places. Here is what each translation choice produces for that one day:

| Translation choice | Daily accrual |
|---|---|
| The batch: 365 days, `ROUNDED` at the final store | 0.684932 |
| A translation that forgot `ROUNDED` (COBOL truncates) | 0.684931 |
| A translation that assumed a 360-day year | 0.694444 |

The missing `ROUNDED` costs a millionth a day. The wrong day-count costs nearly a hundredth a day: about 0.29 a month on this one account, or about 28,500 a month across 100,000 such accounts (an illustrative book). The biggest error came from a value set in **another program**, which is exactly what a good explanation flags.

#### Why rewriting COBOL with an agent is risky

It's tempting: "the agent explained it perfectly, so let it translate it to C#." Here's why ApexBank doesn't.

1. **Decimal arithmetic semantics.** COBOL does exact fixed-point decimal arithmetic. Each field's precision comes from its `PIC` clause, intermediate precision follows the compiler's rules, and results are truncated unless `ROUNDED` is used. `ROUNDED` by default rounds a half away from zero on common compilers (check your compiler's documentation and options). A C# translation has to reproduce every truncation and rounding point exactly. `double` would be a disaster, and even `decimal` needs explicit scale and rounding at the same steps.
2. **Character encoding and sort order.** Mainframe data is usually EBCDIC, not ASCII, and the two collate differently. In EBCDIC, letters sort before digits and lower case sorts before upper case. In ASCII, it's the other way round on both counts. A sort step on mixed account keys produces a different order, and every control-break subtotal in the report after it changes.
3. **Behaviour that lives outside the program.** Compiler options, JCL parameters, dataset definitions, restart and checkpoint logic, and condition codes that skip later steps. The source file is not the whole program.
4. **Downstream contracts.** Dozens of consumers expect exact fixed-width files at exact times in the batch window.
5. **No oracle without parallel runs.** Proving equivalence means running old and new side by side over many business cycles: month-end, quarter-end, year-end, leap years and holidays, with record-by-record reconciliation.
6. **The experts are the bottleneck.** Every translated line needs review by one of two people, and their time is the scarcest resource in the building.

Hemant's rule is short: ***"Agents explain COBOL. Humans change COBOL. A rewrite is a programme, not a prompt."*** If ApexBank ever re-platforms the batch, it will be a separately funded programme with months of parallel runs. Agent-drafted translations would be drafts for experts to review, and only parallel runs would prove them.

> **Production war story:** this is a general pattern reported across the industry, not one bank's incident. A team translated a batch sort-and-report step to a modern language. Every unit test passed. On the first parallel run, the subtotals didn't match, because the new code sorted keys in ASCII order while the original sorted in EBCDIC order. Nobody had thought to test the *order* of records, only their values.

> **Boundary check:** "agents explain" doesn't mean "agents are right". Explanations are drafts with the same Read and Inferred labels as maps, and the mainframe team confirms them. The rule also only works while the experts are still here; it's a reason to start knowledge capture now, not a reason to wait.

**Edge cases and exceptions:**

- **`REDEFINES`.** The same bytes can mean two layouts, chosen by a type field elsewhere in the record. Ask the agent to name the field that decides, and treat any explanation without one as Inferred.
- **`OCCURS DEPENDING ON`.** Variable-length records. Synthetic test records must keep the count field and the actual number of entries consistent, or the job abends before it tests anything.
- **Packed-decimal signs.** `COMP-3` stores the sign in the last half-byte, and positive, negative and unsigned values use different sign codes. Agree with the mainframe team how signs appear once their process converts output to text, before you write a comparison script.

> **Mini-challenge:** an agent's "draft for expert review" translates `2100-CALC-ACCRUAL` as `Math.Round(balance * rateBps / 10000m / 365m, 6)`. Name two things a mainframe specialist should challenge.

<details><summary>Answer</summary>

The hard-coded `365m`: `WS-DAYS-IN-YEAR` is set elsewhere and may be 360 for some products. The rounding: `Math.Round` on a `decimal` defaults to banker's rounding, while `ROUNDED` rounds halves away from zero on common compilers, and at six decimal places exact midpoints do happen.

</details>

#### Test data for the batch

Batch characterisation works at the **job** level. The mainframe team runs a job on a fixed input dataset and keeps the output dataset and its control totals as the approved result. Agents help in three places: drafting boundary-value records as a readable spec (which the team converts with their own utilities), writing comparison scripts for the output once the team's process has converted it to text, and documenting what each test dataset covers. Real customer data never goes into a prompt.

### Step 5: context limits in huge repos

**In plain English:** a model can only pay attention to what's in front of it, and you pay for everything in front of it on every turn. On a huge repo, the skill is choosing the small set of files and notes that matter for this task.

All the Claude 5 family models have a 1M-token context window. That sounds like it should swallow a legacy repo whole. It doesn't, for three reasons:

- **It doesn't fit.** `ApexCore` is about 2.1 million lines. At roughly 10 tokens a line, that's around 20 million tokens. The window holds about 5% of it.
- **It costs money on every turn.** Context is re-sent with each request. A session that carries 600K tokens of context for 30 turns sends 18 million input tokens. At Sonnet 5.5's list price of $2 per million input tokens, that's about **$36 of input** for one session, or about $72 on Opus 5.5 at $4. A curated 60K-token context over the same 30 turns costs about **$3.60**. (List price, Dec 2026 — check current pricing; Foundry bills in Claude Consumption Units. Prompt caching cuts the cost of repeated context a lot, so check current caching prices and support on your platform.)
- **More isn't better.** Burying the 40 files that matter under 4,000 that don't makes the model's job harder, not easier.

> **Aha!** A bigger context window is a bigger desk, not a better filing system. You still have to decide what goes on the desk.

Here's the curation toolkit Hemant's team uses:

| Technique | What it does | ApexCore example |
|---|---|---|
| **Explorer subagents** | Each reads widely in its own context and returns a short, cited summary. The main session sees only the summary. | `legacy-explorer` traces callers of `FeeCalculator` across 146 projects and returns one page. |
| **Path-scoped rules** | Files in `.claude/rules/` with `paths:` frontmatter load only when Claude works on matching files. | `fees.md` loads only for `src/ApexCore.Fees/**`. |
| **Nested `CLAUDE.md` files** | A `CLAUDE.md` in a subfolder loads when Claude reads files in that folder, not at start-up. | `src/ApexCore.Batch/CLAUDE.md` explains EOD scheduling. |
| **`claudeMdExcludes`** | A setting that skips `CLAUDE.md` files matching glob patterns, useful when other teams' memory files would otherwise load. Check the settings docs for the exact syntax. | Skips the vendored third-party folders' instruction files. |
| **An index** | A one-line-per-project file that says what each project does, its entry points, its owner and a link to its map. | `docs/agent-index.md`, about 150 lines for 146 projects. |
| **Deny rules on noise** | `permissions.deny` with `Read(...)` rules stops Claude reading generated or vendored files. | `*.Designer.cs`, `Service References`, `packages/`, `bin/`, `obj/`. |
| **Sparse checkout and start in a subfolder** | `git sparse-checkout` gives a session only the folders it needs. | A migration session sees one project and its tests. |
| **Fresh sessions** | One task per session; `/compact` when a session grows; `/clear` between tasks. | Each batch-migration run starts a new session per project. |
| **Search over docs** | Wikis, ADRs and runbooks are served through an MCP server over Azure AI Search, so they're fetched only when needed. | See [Chapter 4](#agentic-context) and [RAG with Azure AI Search](#azure-rag-search). |

> **Watch out!** Deny rules on the `Read` tool don't stop a shell command such as `type` or `cat` from reading the same file. If a file must not be read at all (secrets, customer extracts), use the sandbox's `sandbox.filesystem.denyRead` setting as well, and keep such files out of the repo in the first place.

> **Boundary check:** curation is work, and it decays. An index nobody updates sends sessions to the wrong project with total confidence. Prompt caching changes the cost of a big context, not its quality: a cached pile of 4,000 irrelevant files is cheaper, and still a pile.

**Edge cases and exceptions:**

- **The answer is in another repo.** Stored procedures, report definitions and the COBOL mirror live elsewhere. Give explorers read access to those repos explicitly, or the map will say "no callers" when the callers are next door.
- **`/compact` drops a detail you needed.** Compaction summarises. Before compacting a long session, have the agent write its findings to a file in `docs/maps/`, so nothing important lives only in the conversation.

### Step 6: migration programmes with agents

Some legacy work is the same change made hundreds of times: converting 146 project files to SDK-style, replacing `ConfigurationManager.AppSettings` lookups with an options abstraction, swapping a logging library, upgrading a serialiser. In the Java and JavaScript worlds this kind of tool is called a **codemod**: a program that rewrites code mechanically.

**In plain English:** when the same change has to be made hundreds of times, write a program to make it, let the agent handle only the awkward leftovers, and let a script (not the agent) decide whether each batch passed.

**The everyday analogy:** the cord above a car assembly line. Any worker who spots a defect pulls it, and the whole line stops. The fix goes into the process, so the next thousand cars don't have the same fault. Where the analogy breaks: a car line stops for a few minutes. A batch run stays stopped until a human looks, which is the point: an unattended run that "keeps going on failure" is how one bad prompt becomes 100 bad PRs.

The trick is knowing which parts should be mechanical and which need judgement:

1. **Deterministic first.** If a change can be written as a rule, use a deterministic tool: a Roslyn analyzer with a code fix, `dotnet format`, or OpenRewrite recipes for the Java estate. Better still, **have the agent write the codemod.** You review the codemod once, and it then runs identically 146 times. That's far easier to trust than 146 separate agent sessions.
2. **The agent handles the judgement remainder.** The 10–20% of call sites that don't fit the rule go to an agent, one project at a time.
3. **Small batches, leaf projects first.** One project per PR. Start with projects nothing else depends on, so a mistake can't ripple.
4. **Verification gates outside the agent.** A script, not the agent, decides whether a batch passed: did it stay in scope, is the diff small enough, are the golden files untouched, do both runtimes build, do the characterisation tests pass on both, does the whole solution still build?
5. **Stop on the first failure.** A failing batch halts the whole run. A human looks at it, and the fix goes into the prompt, the rules or the codemod, so the next 100 projects benefit, not just this one.
6. **A ledger for every batch.** Project, branch, session ID, cost, and each gate's result, in an append-only file. Auditors and Rekha's model-risk team both ask for it.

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

**How it went.** Over six weeks the batch converted 118 of the 146 project files to SDK-style. The run stopped nine times. Two stops were real bugs in the agent's approach (it kept dropping a `<Content>` item that copied a config file to the output folder), and the fix went into the path rules. Four were flaky legacy tests, which the team fixed or quarantined. Three were the scope gate catching the agent "helpfully" editing a neighbouring project. Hemant reviewed the first ten PRs personally. After that, review moved to the owning teams with a checklist, and Hemant sampled one PR in five.

**A real-life worked example: codemod plus remainder.** Replacing `ConfigurationManager.AppSettings` lookups across `ApexCore` (counts illustrative):

| Kind of call site | Count | Who changes it |
|---|---|---|
| A constant key, such as `AppSettings["FeeCutoffHour"]` | 1,950 | A Roslyn code fix the agent wrote and Hemant reviewed once |
| A computed key, such as `AppSettings["Fee_" + region]` | 290 | The agent, one project at a time |
| Read inside a static constructor, so the timing matters | 60 | The agent proposes; a human decides |

That's 2,300 sites with 15% left for the agent, inside the 10–20% range above.

> **Boundary check:** batching assumes each unit is independent. Shared files such as `Directory.Build.props` or a common assembly-info file can't be changed one project at a time; change them first in a human-reviewed PR.

**Edge cases and exceptions:**

- **A project with many dependants.** Migrating a library used by 40 others forces them all to rebuild. Multi-target it, so consumers still on `net48` keep working.
- **Flaky legacy tests stopping the run.** Quarantine them with an owner and a date. Never let the agent "fix" a flaky test by weakening its assertions; count assertions before and after as a gate.
- **Runaway cost.** One stubborn project can burn a day's budget. The per-project cost limit and `max_turns` in the script turn that into a stop, not a bill.

> **Mini-challenge:** project 37 passes every gate on `net48` but its golden master differs on `net10.0`. The agent's suggested fix is to "regenerate the approved file on net10.0". What do you do?

<details><summary>Answer</summary>

Refuse, and let the run stop. This is differential testing doing its job: `net48` is the oracle, and the difference is a behaviour change. Find the cause (culture, encoding or a changed API default are the usual suspects), fix the code so both runtimes agree, and add the cause to the path rules so later projects don't repeat it.

</details>

> **Small team tip:** You don't need a batch framework for a five-service startup. A shell loop that runs `claude -p` on one service, then runs your tests, then stops if they fail, is 90% of the value. The principle is the same: one unit at a time, a gate that can say no, and a stop on the first failure.

### Step 7: people, pairing agents with the engineers who hold the knowledge

The hardest part of legacy work was never the code. It's that the reasons behind the code live in a few people's heads. Agents can't interview a retired developer, but they can make the time of the people who *are* still here go much further.

**In plain English:** the agent does the reading and the writing; the expert does only the remembering. That way an hour of a scarce person's time produces documents, rules and tests that last after they've gone.

**The everyday analogy:** an oral-history project. The interviewer researches for weeks, so the hour with a 90-year-old witness is spent on memories, not on the basics.

**The knowledge-capture loop.** The agent reads a module and drafts the questions. The expert answers them in a short, focused session. The agent writes the answers down as "decision archaeology" notes in `docs/knowledge/`, updates the glossary and path rules, and proposes a named characterisation test for each answer.

Here's how one question went:

> **Agent's question:** `FeeCalculator.cs:88` halves the base fee for product codes starting with `X9`. No comment, no ticket reference. Is this intended, and does the COBOL batch do the same?
>
> **Mainframe specialist's answer:** Yes. X9 accounts came from the bank we acquired. The acquisition contract promised account holders half fees for the life of the account. The batch does it in a different paragraph.

That answer became a glossary entry, a line in the fees rule file, and a test called `X9_products_pay_half_fee`. It will now outlive everyone in the room.

The same loop, step by step, using the X9 question:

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

- **Protect the experts' time.** The agent prepares everything. Sessions last 45 minutes, questions are batched and cited, and answers are recorded.
- **The triad.** Each seam has a knowledge holder, an engineer doing the work, and the agent. The engineer drives; the knowledge holder verifies; the agent does the reading and writing.
- **Give credit where it's due.** Every map and knowledge note has a "Reviewed by" field naming the expert who verified it. The two mainframe specialists had worried the programme was about "replacing us with a chatbot". Seeing their names on the artefacts everyone now relies on changed that conversation.
- **Juniors learn faster, with supervision.** At SwiftLaunch, Uday used the `waitlist-notifier` map to learn the service in an afternoon. Nupur then checked his understanding by asking him to explain it back *without* the map.

> **Enterprise tip:** Put "knowledge capture" on the knowledge holders' objectives and give it real hours. If it's unpaid extra work, it won't happen, and the knowledge will retire with them.

**A real-life worked example.** One 45-minute session on the fees module (counts illustrative): the agent prepared 12 cited questions. The mainframe specialist answered 10 and parked 2 for a colleague. Out came 10 knowledge notes, 4 new glossary entries, 3 lines in `fees.md` and 6 proposed named tests. Two answers turned out to be partly wrong when the tests ran, and both were corrected in a 10-minute follow-up.

> **Boundary check:** knowledge capture records what people remember, and memory is fallible. Every answer becomes a test before anyone relies on it. It also doesn't replace succession planning: written notes help a new engineer, but someone still has to own the system.

**Edge cases and exceptions:**

- **Two experts disagree.** Record both answers. The test shows what the code does today; the business owner decides what it should do.
- **"It's always been like that."** Don't invent a reason. Record it as **Unknown** in the quirks register, pin it with a test, and name an owner.
- **Answers that include customer details.** Experts tell stories about real accounts. Redact names and numbers before a note is committed.

### SwiftLaunch: the same loop, in miniature

Pranav took the bank's approach and shrank it to fit a six-person startup. It took two days instead of twenty minutes, and it worked:

1. **Comprehend.** Nupur ran a map session on `waitlist-notifier` in plan mode. Thirty minutes later she had a one-page map, a list of 11 quirks, and a surprise: the scheduler relied on a `TZ` environment variable set only in the old container definition, so "send at 9 a.m." meant 9 a.m. US Eastern, not UTC.
2. **Pin.** Chirag had Claude write snapshot tests that render the exact email for 40 waitlist scenarios (spot opens, waitlist closes, duplicate sign-up, unsubscribed user) and record which users get one and when.
3. **Change, in three PRs, not one.** PR 1: the Node upgrade only, snapshots unchanged. PR 2: the TypeScript conversion, snapshots unchanged. PR 3: SMS, with new snapshots for the new behaviour.
4. **Verify.** Tara ran the old and new containers side by side against a copy of the waitlist table for a day and compared the outbound message logs.

Pranav's summary to you: *"Same work, three reviewable PRs instead of one nobody could review, and we found the timezone thing before customers did."*

> **Boundary check:** the side-by-side run worked because both containers wrote to logs, not to real customers. A notifier run twice against live data sends every email twice. Point the old and new copies at a message sink, or at a test provider, before you compare them.

> **Mini-challenge:** the old container ran with `TZ` set to US Eastern, and the new one runs in UTC. In January, when does the new container send the "9 a.m." waitlist email, in US Eastern time?

<details><summary>Answer</summary>

At 4 a.m. In January, US Eastern is five hours behind UTC, so 9 a.m. UTC is 4 a.m. Eastern: every email arrives five hours early (four in summer). The fix is to make the time zone an explicit setting with a test, not an accident of the container definition.

</details>

The two attempts side by side:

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

### SwiftLaunch

| | SwiftLaunch (6 engineers, a handful of services) |
|---|---|
| **Challenges** | A few services nobody remembers; no tests; the original author is gone; pressure to ship features, not archaeology. |
| **Available solutions** | A map session in plan mode; snapshot or golden-master tests with the existing test runner; small PRs; a side-by-side run in a second Container Apps revision. |
| **How to choose** | Map and pin only the service you're about to change. Skip anything you'll delete within a quarter. |
| **Advantages** | Fast. A whole service can be mapped and pinned in a day or two. Everyone can read the map. |
| **Disadvantages** | No one has deep history to verify the map against, so runtime evidence (logs, a side-by-side run) carries more weight. |
| **Hidden costs** | Snapshot tests that are approved without being read; the temptation to skip pinning "just this once"; tokens spent re-mapping the same service because the map wasn't committed. |

### ApexBank

| | ApexBank (650 engineers, 1,400 repos, mainframe) |
|---|---|
| **Challenges** | Huge repos beyond any context window; 11% coverage; knowledge concentrated in a few people near retirement; COBOL semantics; CAB and auditors; a hard infrastructure deadline. |
| **Available solutions** | Comprehension packs with verification; characterisation and differential tests on both runtimes; strangler fig behind APIM; batch migration with the Agent SDK and deterministic gates; path-scoped rules, indexes and explorer subagents; knowledge-capture sessions. |
| **How to choose** | Pick seams by value, risk and how easily you can compare old and new. Start read-only. Use deterministic codemods wherever a rule exists, agents for the remainder. Never let an agent rewrite COBOL. |
| **Advantages** | Comprehension that took months now takes weeks; knowledge gets written down; migrations are evidence-backed and auditable; experts spend their time verifying, not reading. |
| **Disadvantages** | Slower to start; needs a platform setup (Foundry, pinned models, managed settings); depends on scarce experts for verification. |
| **Hidden costs** | Expert hours for reviews; keeping maps current as code changes; Windows build agents for `net48` tests; parallel-run infrastructure; the ledger and evidence for model-risk reviews. |

> **How to choose:** if the code has no tests, the agent's first PR **adds tests and changes nothing else**. If the knowledge isn't written down, the agent's first session **writes it down**. Only then let an agent change behaviour, one seam at a time, behind a gate that can say no.

## The Claude + Azure blueprint

Everything below lives in the `ApexCore` repo, except the COBOL rule file, which lives in the mainframe mirror repo. The connection to Claude (Foundry behind the APIM gateway, Entra tokens, pinned model deployments, OpenTelemetry, the sandbox) comes from the managed settings in [Chapter 9](#agentic-enterprise), so this chapter adds only what legacy work needs.

> **Watch out!** Two platform facts shape this setup. Claude Code's sandbox isn't available on native Windows, and `net48` tests need Windows. So Hemant's engineers run Claude Code in WSL2 on their Dev Boxes for comprehension and test-writing, and the `net48` build-and-test gates run on Windows build agents in the pipeline. Check the current support matrix for both before you copy this.

### 1. The legacy `CLAUDE.md`

Short, specific, and focused on what an agent would otherwise get wrong. The glossary and index are imported, not pasted.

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

> **Boundary check:** `CLAUDE.md` is guidance, not enforcement. The model reads it at the start of every session and usually follows it, but "never edit golden masters" is only guaranteed by the deny rule, the hook and the pipeline gate in sections 3 and 8.

### 2. Path-scoped rules

This rule loads only when Claude works on the fees project or its tests. Every line came out of a comprehension session or a knowledge-capture answer.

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

And this one lives in the mainframe mirror repo as `.claude/rules/cobol.md`:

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

Under ApexBank's managed settings (`allowManagedPermissionRulesOnly` and `allowManagedHooksOnly`), the platform team ships these repo rules and the hook through the private plugin marketplace rather than letting the repo add them on its own. The shape is the same either way. Check the settings docs for the exact `claudeMdExcludes` pattern syntax.

The deny rule and the hook overlap on purpose. The hook gives the agent a clear reason, which stops it retrying in a loop:

> **Mini-challenge:** the deny rule and the hook both cover `Edit` and `Write`. Could the agent copy a `.received.txt` file over the `.approved.txt` file with a shell command instead?

<details><summary>Answer</summary>

Neither control sees it: the hook's matcher is `Edit|Write`, and the deny rule is on `Edit`. What stops it is that `cp` isn't on the allow list, so an interactive session asks a human, and an unattended run has nobody to approve it. The last line of defence is the batch script's gate that checks the golden files are untouched.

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

`.claude/agents/legacy-explorer.md`. Read-only tools, its own context window, and a strict return format so the main session gets a page, not a dump.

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

`.claude/skills/map-module/SKILL.md`. It runs in a forked context and writes exactly one file.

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

Saved as a reusable prompt in `docs/prompts/characterise.md`. Note the two hard stops: one for the human to approve the matrix, one for any seam.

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

First, the legacy class, simplified for the chapter. It's plain C# 7.3, which is what `net48` projects compile by default.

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

Now the characterisation tests. One golden master covers the whole matrix (3 × 2 × 4 × 3 × 3 × 2 = 432 rows). Two named tests pin the rules that matter most, so a failure tells you *which* promise broke.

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

If Sachin's "simplified rounding call" had met this suite, `Half_cent_fees_round_away_from_zero_to_match_the_EOD_batch` would have failed in seconds, with a message naming the exact business promise it broke.

The test project starts on `net48` only. Once `ApexCore.Fees` multi-targets, the batch script below switches it to both runtimes, and the **same approved file** must pass on each:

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

One project at a time. The agent does the edit; **the script** runs every gate; the first failure stops the whole run. It runs on a Windows build agent, because the `net48` tests need Windows.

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

A few design choices worth naming:

- **The agent can't mark its own homework.** Every gate is plain code. The agent's opinion of its own work isn't one of the gates.
- **Tools outside the allow-list need approval, and nobody is there to give it** in an unattended run. Check the SDK's permission docs for exactly how unapproved tool requests behave in your version, and add a `can_use_tool` callback if you want explicit, logged denials.
- **The second runtime is switched on by the script, not the agent.** It's a mechanical edit, so a deterministic tool does it.
- **Stopping leaves evidence.** The ledger line and the failed diff go to the pipeline's artefacts.

- **The Windows build agent has no Claude Code sandbox**, so the compensating controls are a narrow tool list, an ephemeral agent, no secrets beyond a workload identity that can only reach the gateway, and the spoke's firewall.

### 9. Running the batch in Azure Pipelines

There's no official Claude integration for Azure Pipelines, so you run the SDK yourself in a job. This one runs by hand, one small batch at a time.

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

The Agent SDK drives the Claude Code CLI. Recent Python SDK releases bundle it, but check the SDK docs, and mirror npm through Azure Artifacts if your agents need to install it separately.

### Legacy risk checklist

Run this before any agent changes a legacy module:

- [ ] A comprehension pack exists, was reviewed by a named knowledge holder, and matches the current code.
- [ ] Characterisation tests are in place, and you've **proved they can fail**.
- [ ] Every quirk is labelled Keep, Bug or Unknown, with an owner.
- [ ] The change touches money, dates, rounding, encoding, sorting or time zones? Then targeted tests for those exist first.
- [ ] Any "dead code" claim is backed by runtime evidence across a full business cycle.
- [ ] Hidden wiring has been searched: the container XML, `web.config`, reflection factories, stored procedures, reports.
- [ ] The change is one seam, one project, and reversible by a routing change or a revert.
- [ ] Both runtimes produce identical golden-master output.
- [ ] For COBOL, the agent only explains and documents. Changes go through the mainframe team's own process.
- [ ] The knowledge holder is named as a reviewer and is available this week.
- [ ] The CAB record carries the evidence: gate results, the ledger entry and the parallel-run report.
- [ ] The rollback has been rehearsed in UAT.

### Guardrails checklist

- [ ] Comprehension sessions start in plan mode.
- [ ] Explorer subagents are read-only (`Read`, `Grep`, `Glob`).
- [ ] Golden masters are protected by a deny rule **and** a hook.
- [ ] Generated and vendored code is denied to `Read`, and secrets are kept out of the repo and covered by `sandbox.filesystem.denyRead`.
- [ ] Path-scoped rules carry every business rule an agent could break.
- [ ] Batch runs: one project per PR, deterministic gates, stop on the first failure, a ledger line per project.
- [ ] Per-project cost limit and `max_turns` on every headless run.
- [ ] Models are pinned to deployment names; no auto-upgrading deployments.
- [ ] Agents never connect to the mainframe or touch production data.
- [ ] Every map and knowledge note names the human who verified it.

## War stories

**The dead code that wasn't.** An explorer reported that `QuarterEndAdjustmentHandler` had "no callers" and was "safe to delete". The claim was labelled **Inferred**, so it went to Hemant before anyone acted. Application Insights for the last 60 days showed zero calls too, which looked conclusive. But the handler was created by `TypeFactory` from a name in the `FeatureHandlers` table, and it only ran on the first business day after quarter-end. The 60-day window had missed it by a week. The rule changed that day: dead-code claims need runtime evidence across a full business cycle, and anything near quarter- or year-end needs the knowledge holder's sign-off as well.

**The golden master nobody read.** At SwiftLaunch, Chirag approved the 40 email snapshots for `waitlist-notifier` in one click. One of them showed that users who had unsubscribed still got "a spot has opened" emails. That was a real bug, and the snapshot now pinned it as approved behaviour. The Node upgrade preserved it faithfully, and a customer complained a week later. Nupur's fix was procedural, not technical: approving a golden master is a review, not a click. Every approval PR now needs a second reader, and every surprise goes into a short quirks list with a "keep or fix" decision.

**The million-token session.** An engineer new to the batch scheduler loaded the whole `ApexCore.Batch` folder into one session "so it knows everything", then asked questions for an afternoon. The gateway's per-user limit throttled him twice, and Bhavna's showback report flagged the day as the most expensive session of the month. The answers were also *worse* than those from the explorer-based map, which cited its sources. The fix was a 20-minute pairing session on context curation, and a line in the onboarding lab: "the index first, explorers second, whole folders never."

## Interview corner

**Q: The context window is a million tokens. Why not just give the agent the whole repo?**
Because it doesn't fit (a 2-million-line repo is around 20 million tokens), because you pay for the context on every turn, and because burying the relevant files under irrelevant ones makes the answers worse. Curate instead: an index, explorer subagents, path-scoped rules and deny rules on generated code. More in [Tier 1](#agentic-interview-tier1).

**Q: What's a characterisation test, and why write one before an agent changes legacy code?**
It records what the code does today, not what it should do. It gives the agent a feedback loop that can say no, and it turns "did anything change?" into a red or green light. Bugs get pinned too, on purpose, and fixed later as separate, approved changes. See [Tier 2](#agentic-interview-tier2) for test strategy questions.

**Q: How would you move a .NET Framework 4.8 service to modern .NET with agents?**
Strangler fig, one seam at a time: SDK-style project first, characterisation tests on `net48`, multi-target, the same golden master on both runtimes, the new service behind a routing facade, shadow then parallel run, cut over by percentage. Deterministic gates on every batch, and a stop on the first failure. The full architecture-review version is [Tier 3, Q58](#agentic-interview-tier3).

**Q: Would you let an agent rewrite COBOL?**
Not as a prompt. Agents are excellent at explaining COBOL, decoding copybooks, mapping JCL job streams and drafting test data. A rewrite has to reproduce decimal truncation and rounding, EBCDIC collation and behaviour that lives in compiler options and JCL, and only months of parallel runs can prove it. Explain with agents, change with experts, and fund a rewrite as a programme.

**Q: The two people who understand the batch retire in three years. What do you do this quarter?**
Start knowledge-capture sessions now. The agent reads and drafts the questions, the experts answer, and the agent writes decision-archaeology notes, glossary entries and a named test per answer. Give the experts real hours and visible credit. [Chapter 10](#agentic-change-roi) covers the people side of agent adoption.

## Check your understanding

**1.** Why are an agent's mistakes on legacy code more dangerous than on greenfield code?

<details><summary>Answer</summary>

On greenfield code, mistakes are usually loud: the build breaks or a test fails. On legacy code with little test coverage, they're silent. Sachin's PR passed 140 tests at 11% coverage while changing 1,912 fees.

</details>

**2.** A golden master test passes after a migration. What exactly has it proved?

<details><summary>Answer</summary>

That the outputs for the inputs in the matrix didn't change. Not that they're correct, and nothing about inputs outside the matrix.

</details>

**3.** What happens if an agent "fixes" a bug it finds during a .NET Framework to .NET 10 migration?

<details><summary>Answer</summary>

The differential test goes red, and even if someone re-approves it, a business change has slipped in without business sign-off, mixed into a migration nobody will review as a behaviour change. Bugs go in the quirks register and are fixed separately.

</details>

**4.** Which would you choose for converting 146 project files to SDK-style: 146 agent sessions, or one agent-written codemod plus agent sessions for the leftovers?

<details><summary>Answer</summary>

The codemod plus leftovers. You review the codemod once and it behaves identically every time; the agent handles only the 10–20% that needs judgement.

</details>

**5.** An explorer says a handler has no callers, and 60 days of telemetry agree. Can you delete it?

<details><summary>Answer</summary>

Not yet. Reflection-based factories and quarter-end or year-end jobs can hide callers from both a text search and a 60-day window. You need runtime evidence across a full business cycle, and the knowledge holder's sign-off near period-ends.

</details>

## Key takeaways

- **Legacy is where agents help most and fail most.** They read and trace brilliantly, but without tests their mistakes are silent and without history their confidence is unearned.
- **Comprehension comes first:** maps, call graphs, data-flow notes and, above all, a business glossary. Verify every map with citations, confidence labels, runtime evidence and a knowledge holder.
- **Pin behaviour before you change it.** Characterisation tests and golden masters give the agent a feedback loop. Prove they can fail. Never fix bugs during a migration.
- **Strangle, don't rewrite.** One seam at a time, multi-target, run the same golden master on both runtimes, and route traffic gradually behind a facade. See [breaking the monolith](#services-breaking-monolith).
- **Agents explain COBOL; humans change COBOL.** Decimal semantics, EBCDIC collation and behaviour outside the source make agent rewrites risky.
- **A 1M-token window still needs curation:** explorer subagents, path-scoped rules, nested `CLAUDE.md` files, `claudeMdExcludes`, an index and deny rules on noise.
- **Migration programmes are batches with gates:** deterministic codemods where a rule exists, the agent for the remainder, one project per PR, stop on the first failure, a ledger for every batch.
- **Pair agents with the people who hold the knowledge.** Their time is the real bottleneck, and their names belong on the artefacts.

## Sources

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
