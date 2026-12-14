---
title: Chapter 3 · Architecture decision records and RFC culture
track: Enterprise Architecture
date: 2026-12-02
summary: In month 2 NexaCorp argues about Cosmos DB vs Azure SQL for the third time, so you give the company a memory (ADRs in the repo), a way to think out loud (RFCs) and a review board that unblocks instead of queues.
---

## In short

An organisation that can't remember its decisions will keep making them again, at full price, every time someone new arrives. This chapter fixes that with three small, boring, powerful habits:

- **Architecture decision records (ADRs).** A one-to-two-page note in the repo that says what was decided, why, and what it costs. Michael Nygard's 2011 format has five parts: **Title, Status, Context, Decision, Consequences**. MADR is a richer variant that adds the options you considered and how you scored them.
- **RFCs (requests for comments).** A written proposal that people can comment on for a fixed time *before* a big decision. The RFC is the conversation; the ADR is the record of how it ended.
- **A review board that unblocks.** Most decisions don't need approval at all; they need *advice*. You keep formal approval for the few one-way doors, put a service-level agreement on every review, and run the whole thing asynchronously first.

By the end you'll have:

- a complete, filled-in **ADR-0007** (Azure SQL Hyperscale for the policy ledger, not Cosmos DB);
- an **MADR-style ADR**;
- a filled **RFC-012** (consolidating the two payment services);
- an **ARB charter with SLAs**;
- a **decision log index**;
- the GitHub and Azure DevOps wiring that makes all of it a pull request rather than a meeting.

> **Aha!** ADRs are not documentation. Documentation describes what the system *is*. An ADR describes why it *became* that way, which is the one thing you can never reverse-engineer from the code.

## The organisational crisis

### Month 2, Tuesday, 10:40: the third time

It's month 2 of your new job as NexaCorp's principal architect. You're in the third-floor kitchen waiting for the kettle when your laptop chimes three times in ten seconds. The preview reads *"Why is the ledger on SQL?"*, and the reaction count under it is already climbing. A staff engineer who joined the Policy team three weeks ago has posted in the `#eng-architecture` Teams channel:

> "Quick one. Why is the policy ledger on Azure SQL? We're going to hit scale limits. Cosmos DB would give us elastic throughput and multi-region writes. Happy to put together a spike."

It's a reasonable question from a capable engineer. By lunchtime the thread has 140 replies. By the afternoon it has three camps:

- **The Cosmos camp** quotes partition-level throughput figures and a conference talk.
- **The SQL camp** says "we decided this already" but can't say when, by whom, or why.
- **The tired camp** says "not this again" and mutes the channel.

Saurabh Kohli, the brilliant but blunt senior engineer you've started mentoring, sends you a private message:

> "This is the third time. We had this exact fight about eighteen months ago and again last spring. Same arguments, same people, same ending. Nobody wrote it down."

He's right. You go looking for the original decision. You find:

- a Teams chat from a year and a half ago between two people, one of whom has since left;
- a Confluence page called "Ledger DB thoughts" that ends mid-sentence;
- a slide in a quarterly review that says "SQL for ledger ✅" with no reasoning.

That's it. The reasoning that kept NexaCorp's most regulated data on a relational database (multi-row transactions, audit reporting, point-in-time restore) lived in one person's head, and that person now works somewhere else.

What's at stake isn't really a database. If the spike goes ahead, two Policy engineers spend a month on it in the run-up to the EU launch. If it "succeeds", it starts a migration of seven years of regulated history that nobody has costed. And if it fails, the fourth debate is already booked for whenever the next confident newcomer arrives. The kettle clicked off ten minutes ago. You haven't noticed.

### What the third debate actually cost

You do the sums on a sticky note, because you'll need them for Sushant:

| Item | First debate | Second debate | Third debate |
|---|---|---|---|
| People pulled in | 8 | 11 | 14 |
| Hours each (meetings, threads, spikes) | about 6 | about 7 | about 8 so far |
| Engineer-hours | about 48 | about 77 | about 112 |
| Outcome | "Stay on SQL" | "Stay on SQL" | Not yet decided |
| Written record | Teams chat | None | This thread |

Roughly 240 engineer-hours, which is six weeks of one engineer, spent reaching the same conclusion three times. And that's one decision. When you ask around, people name a dozen more that "keep coming back":

- the message broker;
- the front-end framework;
- whether the two payment services should merge;
- the API gateway;
- how teams should get Azure subscriptions.

### The archaeology

You spend two days with Saurabh doing decision archaeology: listing every significant architecture decision anyone can remember from the last two years and finding where its reasoning lives.

```mermaid
pie title Where 41 remembered decisions were recorded
    "Teams chats only" : 17
    "Email threads" : 7
    "Stale Confluence pages" : 6
    "Slides with no reasoning" : 2
    "Nowhere at all" : 9
```

Nine decisions had no record anywhere. Seventeen lived in chat, which is searchable in theory and useless in practice: a chat thread has no status, no owner, no "this replaces that", and no way to tell a joke from a ruling.

### Two failures, one root cause

On Thursday you meet Sushant Grover, the CTO and your boss. He's had Gayatri Khanna, the VP of Product, in his office that morning.

> "Gayatri says architecture is a bottleneck. She cited the old review board: nine weeks to get a design looked at. And now she's watching the Policy team burn a week arguing about databases. She wants to know what architecture is *for*."

You tell him there are two failures, and they look like opposites:

1. **Decision amnesia.** Decisions aren't recorded, so they get relitigated. Every new hire, every reorg and every bad quarter reopens them.
2. **Decision bottleneck.** The previous enterprise architecture team over-corrected by routing everything through a weekly architecture review board (ARB). It approved designs in a meeting, kept no record a team could find later, and had a nine-week queue. So teams stopped asking. That's how NexaCorp ended up with two payment services.

The root cause is the same: **NexaCorp has no system for making, recording and revisiting decisions.** It has meetings and it has chat.

> **Watch out!** The tempting fix for amnesia is *more* governance: "all decisions must go through the ARB." That makes the bottleneck worse, teams route around it again, and you get amnesia plus a queue. The fix has to be *lighter* than what's there now, not heavier.

Sushant gives you the brief in one sentence:

> "Fix how we decide, not what we decide. And I want Gayatri to say architecture got faster."

## The framework in plain English

### An ADR is a ship's log, not a law book

**In plain English:** an ADR is a short note that says "we chose this, here's why, and here's what it costs us", saved where the next person will find it. It exists because code shows *what* you built but never *why*, and the why is the thing that stops a sound decision being undone by someone who wasn't in the room.

**The everyday analogy:** a ship's captain doesn't keep a log so the crew can obey it. The log exists so that when something goes wrong three weeks later, anyone can read *what was known, what was decided and why* at each moment. Nobody rewrites last Tuesday's entry because the weather changed; they write a new entry. Where the analogy breaks: a ship's log records everything, minute by minute. An ADR records only the moments where you chose between real options. Nobody needs an entry for "engines still running".

An architecture decision record works the same way. Michael Nygard described the format in his 2011 blog post "Documenting Architecture Decisions". It has five parts:

| Section | What goes in it | NexaCorp example (ADR-0007) |
|---|---|---|
| **Title** | A short noun phrase with a number. | "ADR-0007: Use Azure SQL Hyperscale for the policy ledger" |
| **Status** | Proposed, Accepted, Deprecated or Superseded. | Accepted |
| **Context** | The forces at play: facts, constraints, pressures. Neutral, no opinions yet. | Ledger needs multi-row ACID, audit reporting, 7-year retention; current tier near its storage ceiling. |
| **Decision** | What you'll do, in active voice: "We will…". | "We will move the ledger to Azure SQL Hyperscale." |
| **Consequences** | Everything that follows, good *and* bad. | Better headroom and fast restore; no multi-region writes; Cosmos remains the choice for quote sessions. |

Nygard's key ideas are small and sharp:

- **Short.** One or two pages. If it's longer, it's probably an RFC or a design doc wearing an ADR's name.
- **One decision per record.** Not "the payments architecture". One decision.
- **Numbered and sequential.** ADR-0007 is always ADR-0007, even after it's superseded.
- **Immutable once accepted.** You don't edit the decision. You write a new ADR that supersedes it, and you mark the old one "Superseded by ADR-0019".
- **Kept with the code.** In the repo, in plain text, reviewed like code.

```mermaid
mindmap
  root((An ADR))
    Title
      Number
      Noun phrase
    Status
      Proposed
      Accepted
      Deprecated
      Superseded
    Context
      Forces
      Constraints
      Facts at the time
    Decision
      We will
      Active voice
      One decision
    Consequences
      Good
      Bad
      Follow-up work
```

> **Aha!** The most valuable section is **Consequences**, and the most valuable part of it is the *bad* consequences. "We accept that the ledger can't take multi-region writes" is the sentence that stops the fourth debate, because the next person who arrives saying "but Cosmos does multi-region writes" finds that you knew, weighed it, and chose anyway.

#### Worked example: the fourth newcomer meets ADR-0007

Fast-forward to month 3. A new joiner on the Claims team asks the same Cosmos DB question in the same channel. Saurabh replies with one link. The joiner spends ten minutes on the Context and the scoring table, finds their real worry (EU growth may double write volume), sees that ADR-0007 already schedules a capacity review every 6 months against its assumptions, and adds their concern to the next one. Under 20 minutes of one person, against about 112 engineer-hours for the third debate, and the concern went somewhere with a date on it.

> **Boundary check:** an ADR stops *uninformed* relitigation, not *informed* change. If the context really has moved (volumes tripled, a new regulation landed), the record should make reopening easy, through a superseding ADR. And a record is only as good as its Context: "we chose SQL because it's better" ends no debates at all.

**Edge cases and exceptions:**

- **The decision predates ADRs.** Backfill it, labelled "Backfilled from year 1", with the context you can still reconstruct and a line on what you couldn't. A partial, honest record beats a confident myth.

### Nygard vs MADR: pick the lightest one that works

**In plain English:** both are templates for the same note. Nygard's is a postcard: five headings, one page. MADR is a form with extra boxes for the options you weighed, the drivers you weighed them against, and how you'll check the decision is followed. Use the extra boxes only when there are real alternatives worth showing.

**The everyday analogy:** a till receipt versus an itemised invoice. For a coffee, the receipt is all anyone needs. For a wedding reception, the couple wants every line itemised, because someone will ask later why the fish course cost that much. Where the analogy breaks: an invoice lists what you bought, while an MADR's most valuable lines are the options you *didn't* buy, and why.

MADR (originally "Markdown Architectural Decision Records", now usually expanded as "Markdown Any Decision Records") is a community template hosted at adr.github.io. It keeps Nygard's spirit and adds structure for decisions with real alternatives. Check the current MADR release for exact section names; the shape is stable:

| Nygard (2011) | MADR (richer variant) | When the extra matters |
|---|---|---|
| Title | Title | — |
| Status | Status, date, deciders, consulted, informed | When you need to show *who* was asked (audits, cross-team decisions). |
| Context | Context and problem statement | — |
| — | **Decision drivers** | When people disagree about what matters most. |
| — | **Considered options** | When there were real alternatives, which is most of the time. |
| Decision | Decision outcome, with justification | — |
| Consequences | Consequences: good and bad | — |
| — | **Confirmation** | When you want a check that the decision is being followed (a test, a policy, a review). |
| — | Pros and cons of each option | When the next person will ask "did you consider X?" |
| — | More information, links | Always useful. |

The house rule you set at NexaCorp:

- **Nygard** for small, local, reversible decisions. Five headings, one page.
- **MADR** for anything with more than one serious option or more than one team affected.

**Worked example: one team, two decisions, two formats.** In month 2 the Policy team writes two records in the same week:

| | ADR-0004: Cosmos DB for quote sessions | ADR-0007: ledger on Hyperscale |
|---|---|---|
| Options seriously weighed | One; it records a year-1 choice that nobody disputes | Four, A to D |
| Format | Nygard, five headings | MADR-style: drivers, scoring, confirmation |
| Length | Under a page | About two pages |

The tell is the "Considered options" box. If it would hold one item, the MADR boxes are empty ceremony; use Nygard.

> **Boundary check:** a richer template doesn't make a better decision. A scoring table can lend false precision: 4.55 against 4.15 looks decisive, but people chose the weights. Show the weights before the scores, and treat a close result as the start of a conversation, not a verdict.

**Edge cases and exceptions:**

- **A Nygard ADR grows options during review.** Convert it to MADR in the same pull request. The number doesn't change.
- **Two repos use different templates.** That's fine if both have Status, Context, Decision and Consequences. Make the index and any lint check depend only on those four.

### The lifecycle: how a decision is born, lives and retires

**In plain English:** an ADR's status tells you whether to trust it today. A decision is proposed, then accepted or rejected, and later it may be replaced by a newer one or simply stop mattering. The status line is the one part you may change after acceptance.

**The everyday analogy:** a library catalogue card for a book with a newer edition. The old card isn't torn up; it's stamped "see 3rd edition", so anyone who finds it is sent to the current one. Where the analogy breaks: a library still lends the old edition, but a superseded ADR is no longer something you may follow. It's history, kept so you can see how you got here.

An ADR moves through a small number of states. Nygard named four; most teams add **Rejected** so that ideas you said no to are remembered too (that's where half the relitigating comes from).

```mermaid
stateDiagram-v2
    [*] --> Proposed: author opens a pull request
    Proposed --> Proposed: review comments and edits
    Proposed --> Accepted: deciders approve and PR merges
    Proposed --> Rejected: deciders say no, PR still merges as a record
    Accepted --> Deprecated: no longer relevant, nothing replaces it
    Accepted --> Superseded: a newer ADR replaces it
    Deprecated --> [*]
    Superseded --> [*]
    Rejected --> [*]
```

Three rules make the lifecycle work:

1. **Proposed lives in a pull request.** While the PR is open, the ADR is a draft and comments are welcome. When it merges, the status changes to Accepted (or Rejected) in the same commit.
2. **Accepted is immutable.** You may fix a typo or add a link. You may not change the decision or quietly rewrite the context. If the decision changes, you write a new ADR.
3. **Superseding is two-way.** The new ADR says "Supersedes ADR-0007". The old one gets a single-line status change: "Superseded by ADR-0019". Someone who lands on the old record is always one click from the current truth.

> **Watch out!** "Deprecated" and "Superseded" are not the same. **Superseded** means "this decision was replaced by a better one; read that". **Deprecated** means "this no longer applies, and nothing replaces it", such as an ADR about a product NexaCorp has shut down. Mixing them up sends readers looking for a replacement that doesn't exist.

**Worked example: how ADR-0005 became history.** ADR-0005, backfilled in month 2, said internal commands use Azure Service Bus. In month 3 the Payments team needed every command for one customer processed in order, which a plain queue with competing consumers doesn't promise. Here's what happened:

1. RFC-011 proposes Service Bus sessions for payment commands, keyed by customer. Comments close after five working days.
2. Nitin, as approver, accepts it.
3. One pull request adds ADR-0011, which restates the whole rule (Service Bus for internal commands) and adds sessions where ordering matters. Because it restates rather than patches, it replaces ADR-0005 completely.
4. The same pull request changes one line in ADR-0005, to "Superseded by ADR-0011", and updates both rows of the index.

The ordering mechanics themselves are in [Messaging · Service Bus — Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer).

> **Boundary check:** the lifecycle tells you what the organisation *decided*, not what the systems *do*. An Accepted ADR that nobody implemented looks exactly like one that's live. That's why the Confirmation section and the link to delivery work matter, and why "accepted but not delivered" gets a monthly look.

**Edge cases and exceptions:**

- **A new ADR replaces only part of an old one.** Don't mark the old one Superseded; that sends readers away from the half that still holds. Either restate the whole decision in the new ADR and supersede cleanly, or keep both Accepted and add "Amended by ADR-0019 for X" as a link.
- **Two open pull requests both try to supersede ADR-0007.** The second to merge hits a conflict on ADR-0007's status line, which is the point. Make the authors talk before either merges.
- **A rejected idea comes back.** Good ideas are sometimes early. Write a new ADR that references the rejected one and says what changed. Never flip the old record from Rejected to Accepted.

### What deserves an ADR: one-way and two-way doors

**In plain English:** some decisions are cheap to undo and some aren't. Sort them first, then give each the amount of process it deserves: almost none for the cheap ones, real care for the expensive ones.

**The everyday analogy:** a haircut versus a tattoo. Both change how you look. You'll happily let a friend talk you into a new haircut on a Saturday, because it grows back in six weeks. A tattoo deserves a sketch, a night's sleep and a second opinion. Where the analogy breaks: a decision can drift from haircut to tattoo while you're not looking. A new database with no data is a haircut; the same database after a year of regulated history is a tattoo.

Not every decision needs a record. If you require ADRs for everything, you'll get 400 ADRs that nobody reads, and the important ones will drown.

Jeff Bezos's 2015 letter to Amazon shareholders described two kinds of decisions:

- **Type 1, one-way doors.** Consequential and hard or impossible to reverse. Walk through and you can't easily walk back. These deserve slow, careful thought.
- **Type 2, two-way doors.** Changeable and reversible. If you don't like what's on the other side, you walk back. These should be made quickly by small groups or individuals.

The architect's job is to sort decisions into the right door *before* deciding how much process they get. Most organisations get this wrong in both directions: they agonise over two-way doors (which library to use for date formatting) and wave through one-way doors (a primary data store for regulated data).

```mermaid
flowchart TD
    Q1{"Is it hard or costly<br/>to reverse within<br/>6 months?"}
    Q2{"Does it affect more<br/>than one team or<br/>a shared platform?"}
    Q3{"Will someone ask<br/>why in a year?"}
    Q4{"Does it touch regulated<br/>data, money or<br/>security?"}
    ADRF["MADR plus RFC<br/>ARB decides"]
    ADRM["MADR<br/>advice from affected teams"]
    ADRS["Short Nygard ADR<br/>team decides"]
    NONE["No ADR<br/>a PR description is enough"]
    Q1 -->|"Yes"| Q2
    Q1 -->|"No"| Q3
    Q2 -->|"Yes"| ADRF
    Q2 -->|"No"| Q4
    Q4 -->|"Yes"| ADRM
    Q4 -->|"No"| ADRS
    Q3 -->|"Yes"| ADRS
    Q3 -->|"No"| NONE
```

Here's how NexaCorp's own decisions sort:

| Decision | Door | Why | Record |
|---|---|---|---|
| Primary data store for the policy ledger | One-way | Migrating regulated data with seven years of history is a multi-quarter project. | MADR + RFC, ARB decides (ADR-0007) |
| Merging the two payment services | One-way | Org change, data migration, customer impact. | RFC-012, then ADR-0013 |
| Message broker for payment commands | One-way-ish | Every producer and consumer couples to it. | MADR + RFC |
| Moving one service from App Service to Container Apps | Two-way | Reversible in a sprint; the platform team supports both. | Short ADR in the team's repo |
| Choosing a logging library inside one service | Two-way | Local, cheap to swap. | No ADR; the PR description |
| Adopting a sixth front-end framework | One-way for the org | Hiring, shared components, security patching for years. | MADR, advice from the platform team; see [Chapter 5](#ea-tech-strategy) |

> **Aha!** Reversibility isn't a fact about the technology. It's a fact about *your* situation. Swapping a database for a new service with no data is a two-way door. Swapping the same database under seven years of regulated policy history is a one-way door. Ask "how hard is it for **us**, **now**, to undo?"

**Worked example: two NexaCorp decisions through the tree.**

| Question in the tree | Moving one service from App Service to Container Apps | Primary data store for the policy ledger |
|---|---|---|
| Hard or costly to reverse within 6 months? | No: the platform team supports both, and the move back is a sprint | Yes: seven years of regulated history |
| Affects more than one team or a shared platform? | (not asked) | Yes: Finance, Data, Payments, Policy |
| Will someone ask why in a year? | Yes: someone always asks why one service is different | (not asked) |
| Result | Short Nygard ADR, the team decides | MADR plus RFC, the ARB decides |

> **Boundary check:** the door tree sorts a decision at one moment. It doesn't stop a hundred two-way doors adding up to a one-way one: each team's "small" choice of a database can still leave you with thirty databases (that's [Chapter 5](#ea-tech-strategy)). Re-sort a decision whenever its data, users or dependants grow.

**Edge cases and exceptions:**

- **The door closes over time.** A feature flag store with no data is two-way; after a year of every team reading it, it isn't. Add "re-check the door" to the six-monthly review of any platform decision.
- **A two-way door with a one-way side effect.** Trying a new vendor SDK is reversible; sending it customer data for the trial may not be. Sort by the hardest-to-reverse part, not the headline.

> **Mini-challenge:** Mohit's team wants to switch the payment service's internal JSON serialiser to a faster library. Another team wants to change the *event schema* that payment publishes to six consumers. Which needs an ADR, and what kind?

<details><summary>Answer</summary>

The serialiser swap is a two-way door inside one service: no ADR, a clear PR description is enough. The event schema change crosses six consumers, so it's harder to reverse (every consumer must change in step) and it affects more than one team. It needs at least an MADR with advice from the consumer teams, and probably a short RFC because the six consumers will need time to comment. The schema mechanics themselves are covered in [Messaging · Ch 10 · Schemas, testing and migration](#messaging-schemas).

</details>

### Writing blamelessly: the context is a time capsule

**In plain English:** write the record as a calm account of what you knew and what you traded, not as a defence or an accusation. People reopen decisions they don't trust, and they don't trust records that sound like spin.

**The everyday analogy:** an air-accident investigator's report. It never says "the pilot was careless". It says what the instruments showed, what the procedures allowed and what happened next, so the next crew can learn from it without anyone needing to be defended. Where the analogy breaks: an investigator writes after the crash, with hindsight. You write before the outcome is known, which is exactly why the context must stay frozen as "what we knew then".

Most ADRs fail not because they're missing but because they're written as either a sales pitch or a confession. A good ADR reads like a calm witness statement.

**Write the context as the facts at the time.** The next reader needs to know what you knew, not what you hoped. Then, when circumstances change, they can tell whether the decision is still right or just old.

| Instead of this | Write this |
|---|---|
| "Cosmos DB is wrong for us." | "At current volumes (about 400 writes per second at peak, illustrative), multi-document transactions across policies would need a single logical partition, which our access pattern can't guarantee." |
| "The Commerce team built a duplicate service without asking." | "Two teams built payment services in parallel in year 1. At that time the review queue was nine weeks and there was no shared catalogue of services in flight." |
| "We had no choice." | "We considered four options. Two were ruled out by the regulatory reporting requirement. Of the remaining two, we chose…" |
| "This is the best practice." | "This trades X for Y. We accept Y because…" |

Three habits keep ADRs blameless:

1. **Describe forces, not faults.** "The queue was nine weeks" explains a duplicate service better than "Team X ignored the process", and it points at the system you can fix.
2. **Name what you gave up.** If the consequences have no negatives, nobody will trust the positives.
3. **Write for the stranger.** Assume the reader joins in two years, has never met anyone in the room, and is smart. Spell out acronyms once. Link to sources.

> **Watch out!** Never edit an accepted ADR's context to look smarter in hindsight. If you learn something new, write it in the *new* ADR's context: "ADR-0007 assumed write volume would stay under X. In year 2 it reached 3X, so…". That honest chain is what makes the log trustworthy.

**Worked example: rewriting the payhub sentence.** Saurabh's first draft of the ADR-0013 context said: "SME Payments bypassed the review board and built payhub without approval." Mohit's team would read that, and they'd be right to bristle. Here's the rewrite you agree together, and what changed:

| Draft | Rewrite | What changed |
|---|---|---|
| "bypassed the review board" | "the review queue was nine weeks at the time" | A fault became a force you can fix |
| "without approval" | "there was no shared catalogue of services in flight" | Names the missing system, not the missing virtue |
| (nothing on cost) | "each new payment method has since taken about two quarters, built twice" | Adds the consequence that justifies the decision |

> **Boundary check:** blameless doesn't mean vague. You still name systems, numbers and dates, and you still record that a decision turned out wrong. What you leave out is judgement of individuals. Matters of conduct belong in a people process, never in a repo that every engineer can read.

**Edge cases and exceptions:**

- **The honest context is commercially sensitive.** A vendor's price or a contract break clause shouldn't sit in a repo every contractor can read. Write "a commercial constraint (see the restricted procurement file, ref…)" and keep the detail where access is controlled.
- **The context includes a known security weakness.** Describe the risk at the level a defender needs ("this service is not yet behind the private endpoint pattern"), never the step-by-step that would help an attacker.

### ADRs live in the repo, next to the code they govern

**In plain English:** keep each decision record in the same repository as the code it's about, so it's reviewed, versioned and found the same way the code is.

**The everyday analogy:** a recipe card taped inside the spice cupboard, not filed in a binder in the loft. The cook sees it every time they reach for the cumin, and when they change the recipe they cross out the old card in front of everyone.

Wiki pages rot because nobody reviews them. Code doesn't rot as fast because every change goes through a pull request. So put ADRs where the code is:

```text
payments-platform/
  docs/adr/
    README.md          <- the index, generated or hand-kept
    0000-template.md
    0001-record-architecture-decisions.md
    0002-use-azure-container-apps-for-stateless-services.md
    0007-use-azure-sql-hyperscale-for-the-policy-ledger.md
    0013-consolidate-payment-services-into-one-capability.md
  src/
  .github/
    CODEOWNERS
    pull_request_template.md
```

Conventions that save arguments later:

- **Number with four digits, zero-padded**, so files sort properly: `0007-…md`.
- **File name = number + slug of the title.** The slug never changes, even if the title is polished.
- **ADR-0001 is always "Record architecture decisions"**, the decision to use ADRs at all. It sounds silly. It's the record new joiners read first, and it explains the house rules.
- **One place per scope.** A decision local to one service lives in that service's repo. A decision that spans teams lives in a central `architecture-decisions` repo. The index in each repo links to the other.

The flow from idea to record is just a pull request with the right reviewers:

```mermaid
flowchart LR
    A["Author writes<br/>ADR as Proposed"]
    B["Opens pull request<br/>with ADR label"]
    C["CODEOWNERS adds<br/>domain architects"]
    D["Affected teams<br/>comment async"]
    E{"Deciders<br/>agree?"}
    F["Status set to Accepted<br/>PR merges"]
    G["Status set to Rejected<br/>PR merges as a record"]
    H["Index updated<br/>work item linked"]
    A --> B --> C --> D --> E
    E -->|"Yes"| F --> H
    E -->|"No"| G --> H
```

> **Aha!** Merging a *rejected* ADR feels strange the first time. Do it anyway. "We considered moving the ledger to Cosmos DB in month 2 and said no, for these reasons" is exactly the record that would have saved NexaCorp three debates.

> **Try this Monday:** Open your most important repo. Create `docs/adr/0001-record-architecture-decisions.md` with five headings. Then write ADR-0002 about a decision your team made in the last month that someone has already asked "why?" about. That's your first real one, and it'll take 30 minutes.

**Worked example: "why is this service on Container Apps?"** In month 4 a new hire on Policy finds that `quote-api` runs on Azure Container Apps while two sibling services still run on App Service. Here's the trail they follow, without asking anyone:

1. `git log --follow` on the Container Apps Bicep file shows the commit that moved it, which references `AB#4380`.
2. The same pull request added `docs/adr/0002-use-azure-container-apps-for-stateless-services.md`.
3. ADR-0002's Consequences say the two App Service siblings stay put until their next major change, because they hold in-process session state.

> **Boundary check:** "in the repo" works when the people who need the record can read the repo. Auditors, product managers and other business units often can't. Publish the folder read-only (as a wiki, below) rather than copying it; a copy starts drifting on the day it's made.

**Edge cases and exceptions:**

- **The decision spans twenty repos.** Put it in the central `architecture-decisions` repo and add a one-line pointer ADR in each affected repo's index. Never copy the full text into twenty places.
- **The repo is archived or deleted.** Its ADRs vanish with it. Before archiving, move any still-relevant cross-team ADRs to the central repo and leave a redirect line in the index.

### RFCs: thinking out loud before you decide

**In plain English:** an RFC is a written proposal you share *before* deciding, with a fixed date by which people must comment. It lets everyone affected have a say without a meeting, and it ends in a decision on a known day.

**The everyday analogy:** a planning notice tied to a lamppost. Your neighbour wants to build an extension. The council pins up the plans, says "comments by the 14th", and on the 15th a named officer decides. The quiet neighbour's letter counts as much as the loud one's, and the date stops the argument running for ever. Where the analogy breaks: the council is a neutral referee. In an RFC the author often belongs to the team that wants the outcome, so the decider must be someone who can say no.

An ADR records a decision. But big decisions need a place to be *argued* first, in writing, where the quiet engineer in another time zone gets the same voice as the loud one in the meeting room. That place is the **RFC**, a request for comments.

The name comes from the internet's own standards process, where RFCs have been published since 1969. In engineering organisations it means something lighter: a written proposal, open for comments for a fixed time, that ends in a decision.

The difference is simple:

| | RFC | ADR |
|---|---|---|
| Purpose | Explore and propose | Record the outcome |
| Tense | "We propose…" | "We will…" |
| Length | 3–10 pages | 1–2 pages |
| Life | Open, then closed | Permanent, append-only |
| Changes | Edited freely while open | Immutable once accepted |
| Output | A decision | The memory of that decision |

Every RFC that ends in a decision produces at least one ADR. Not every ADR needs an RFC; most are small enough to go straight to a pull request.

The RFC workflow has four stages:

1. **Draft.** The author (usually the team proposing the change) writes the problem, options and recommendation. They share it informally with two or three people to catch obvious gaps.
2. **Comment period.** The RFC is published, with a fixed closing date: five working days for most, ten for org-wide changes. Comments go in the document or the discussion thread, not in side chats.
3. **Decision.** On the closing date, the named decider decides: accept, accept with changes, or reject. They write a short summary of the comments and how each was handled.
4. **ADR.** The outcome becomes an ADR (or several). The RFC is marked closed and links to them.

Here's how RFC-012, the proposal to consolidate NexaCorp's two payment services, actually moved:

```mermaid
sequenceDiagram
    participant M as Mohit Chawla
    participant Y as You
    participant N as Nitin Ahluwalia
    participant J as Jagdish Naidu
    participant A as ARB async channel
    participant G as Gayatri Khanna
    participant S as Sushant Grover
    M->>Y: Draft RFC-012, shared for an early read
    Y-->>M: Add options C and D, and the PCI scope question
    M->>A: Publish RFC-012, comments close in 10 working days
    A->>N: Auto-notify, Commerce payments is affected
    A->>J: Auto-notify, cardholder data in scope
    N-->>A: Concern about migration risk in peak season
    J-->>A: Consolidation shrinks PCI scope, supports option B
    G-->>A: Asks for a date when new payment methods unblock
    M->>A: Revision 2, migration after peak, ACL for old clients
    A->>Y: Comment period closes
    Y->>S: Comment summary and recommendation
    S->>A: Decision, accept option B with phased migration
    M->>A: ADR-0013 opened as a pull request
```

> **Watch out!** An RFC with no closing date is a petition, not a process. Without a date, the person with the most stamina wins, and the RFC drifts for months. Put the closing date in the title if you have to: "RFC-012 (comments close day 10)".

> **Ivory tower alert:** If your RFC template is twelve pages long and needs a cost model, a security review and a capacity plan before anyone may comment, you've rebuilt the nine-week queue in document form. The first draft should be allowed to be rough. The *decision* needs rigour; the *conversation* needs to start early.

> **Boundary check:** an RFC buys better decisions with calendar time. Five to ten working days is cheap for a one-way door and absurd for a two-way one. An RFC also can't produce consensus where interests truly conflict; it makes the conflict visible on time, and then a named decider has to choose.

**Edge cases and exceptions:**

- **Nobody comments.** Silence isn't agreement. If the named reviewers for an affected team haven't commented by day 3, the driver messages them directly. If they still say nothing, the decider records "no response from X" and proceeds.
- **A killer comment arrives the day after closing.** If it reveals a fact the decision depends on (a regulator's rule, say), reopen for a short, named extension. If it's a preference, add it to the record and move on.
- **The comment period hits a holiday or a peak.** Count working days, and don't open org-wide RFCs over the renewal peak or a holiday fortnight. People can't comment on a plan while they're keeping the lights on.

### Who decides: the advice process, DACI and RAPID

**In plain English:** before any decision, agree *who* makes it. Most arguments that never end are really arguments about who gets to decide, dressed up as arguments about technology.

**The everyday analogy:** planning a wedding. The couple decides the venue. They ask both families for advice and they listen, but they don't need a vote. The venue's caterer has a real veto, though: if the kitchen can't feed 200, it doesn't matter how much everyone loves the barn. That's the advice process with one "Agree" role. Where the analogy breaks: a wedding happens once, while an architecture decision lives on, so the record of who decided matters long after the day.

The most common reason decisions get relitigated isn't missing documentation. It's that nobody was clearly *the decider*, so everyone felt they had a veto. You need a decision-rights model, and there are three worth knowing.

**The advice process.** Anyone can make a decision, as long as they first seek advice from (1) everyone meaningfully affected and (2) people with expertise. They must *consider* the advice; they don't have to *follow* it. The decision-maker owns the outcome. The idea comes from the self-management movement in organisational design. Andrew Harmel-Law applied it to software architecture in "Scaling the Practice of Architecture, Conversationally" on martinfowler.com (2021), and it's the single most useful idea in this chapter.

**DACI.** A role chart for one decision:

- **D**river: runs the process and writes the RFC.
- **A**pprover: the one person who decides.
- **C**ontributors: people whose input is needed.
- **I**nformed: people told of the outcome.

**RAPID.** A model from management consulting with five roles:

- **R**ecommend;
- **A**gree (a formal veto, used for legal or regulatory sign-off);
- **P**erform;
- **I**nput;
- **D**ecide.

| Model | Who decides | Best for | Danger |
|---|---|---|---|
| Advice process | The person or team closest to the problem | Two-way doors, team-level and most cross-team decisions | Advice not genuinely sought; "I asked, nobody replied" |
| DACI | One named approver | One-way doors needing a single accountable owner | Approver becomes a bottleneck if overused |
| RAPID | One named decider, with formal "Agree" vetoes | Decisions with regulatory or legal gates (PCI, GDPR) | Too many "Agree" roles turns into consensus by veto |
| Consensus | Everyone | Almost nothing at 260 engineers | Loudest or most stubborn person wins; decisions take months |

NexaCorp's rule: **the advice process by default, DACI for one-way doors, RAPID only when Jagdish's team needs a formal Agree** (PCI DSS scope, GDPR lawful basis, AI governance).

```mermaid
quadrantChart
    title Decision mode by reversibility and blast radius
    x-axis Easy to reverse --> Hard to reverse
    y-axis One team affected --> Many teams affected
    quadrant-1 DACI and ARB decision
    quadrant-2 Advice process plus RFC
    quadrant-3 Team decides alone
    quadrant-4 Advice process plus ADR
    Logging library: [0.1, 0.1]
    Container Apps move: [0.3, 0.2]
    Event schema change: [0.55, 0.7]
    Shared API style guide: [0.3, 0.75]
    Ledger data store: [0.85, 0.55]
    Payment consolidation: [0.9, 0.9]
    Front end framework: [0.7, 0.85]
    Service internal cache: [0.65, 0.15]
```

> **Aha!** "Consult, not approve" is the phrase that changes the culture. For two-way doors, the architect's job is to be *consulted*, so their advice is heard and recorded, but the team decides. For one-way doors, someone named *approves*. When teams discover that 80% of decisions no longer need a permission slip, they stop routing around architecture and start inviting it in.

**Worked example: RFC-012's roles, in each model.**

| Role | Advice process | DACI | RAPID |
|---|---|---|---|
| Mohit Chawla | Proposer, but it isn't one team's call | Driver | Recommend |
| Sushant Grover | — | Approver | Decide |
| Jagdish Naidu | Advice giver | Contributor | Agree, on PCI DSS scope only |
| Nitin Ahluwalia, Ankita Bhosale | Advice givers | Contributors | Input |
| Gayatri Khanna | Advice giver | Contributor | Input |

The advice process column is the giveaway. RFC-012 changes two teams' ownership, so no single team "closest to the problem" can own it. That's what makes it a DACI decision, with one RAPID-style Agree because card data is involved.

> **Boundary check:** a decision-rights model settles *who* decides, not whether they decide *well*. DACI with a distracted approver is just a slower queue, and "I posted it in a channel nobody reads" isn't seeking advice.

**Edge cases and exceptions:**

- **The approver leaves mid-RFC.** Name a new approver in the RFC header before the closing date, and record the change. An RFC with no decider defaults to the status quo, which is a decision too.
- **An Agree role vetoes for reasons outside its remit.** Jagdish's Agree covers PCI DSS scope. If his objection is about the migration timetable, it's Input, not a veto. Write the scope of each Agree into the RFC header, as RFC-012 does.

### Architecture review boards: unblock, don't gatekeep

**In plain English:** a review board is a small group of experienced people who look at the few decisions that are expensive to undo. Its job is to make those decisions better and faster, and to stay out of the way of everything else.

**The everyday analogy:** the triage nurse in A&E. Most people who walk in don't need a consultant; they need a quick look, some advice and to be sent on their way. The nurse sorts in minutes, and only the serious cases get the specialist team. The old board made every patient, sprained ankle or chest pain, wait nine weeks for the same appointment. Where the analogy breaks: patients can't treat themselves, but most teams can make good two-way-door decisions alone. The board's advice is a help, not a prescription.

An architecture review board is a small group that looks at decisions that are expensive to undo. That's all it should be. The trouble is what it tends to become.

The old NexaCorp ARB, as you found it in week 1:

- met every second Thursday for two hours;
- reviewed everything "significant", which was undefined, so teams sent everything or nothing;
- required a 40-slide pack;
- approved or rejected in the room;
- kept minutes in a shared mailbox;
- had a nine-week queue.

The result was predictable. Teams either waited nine weeks or didn't ask. Mohit's team didn't ask, and built a payment service. Nitin's team had asked, was in the queue, and built one too while waiting.

Here's how that felt from a team's side:

```mermaid
journey
    title A team's experience of the old ARB
    section Before review
      Find out a review is needed: 2: Team
      Build a 40 slide pack: 1: Team
      Join the nine week queue: 1: Team
    section Review day
      Present for 20 minutes: 2: Team
      Get questions nobody could answer in the room: 1: Team, ARB
      Told to come back next cycle: 1: Team
    section After
      Start building anyway: 3: Team
      Decision never written down: 1: Team, ARB
```

And here's the redesign you propose. Its principles fit on one card:

1. **Async first.** Reviews happen in writing, in a pull request or discussion thread. The meeting is for the hard cases only.
2. **Time-boxed SLAs.** Every request gets triage within 1 working day, advice within 3, and a decision on a one-way door within 10. If the ARB misses its SLA, the team may proceed with the advice they have, and the ARB records why it was late.
3. **Consult, don't approve, for two-way doors.** The ARB's role is advice. The team decides and writes the ADR.
4. **Approve only one-way doors**, and only those crossing team boundaries or touching regulated data.
5. **Rotating membership.** Domain architects plus two rotating senior engineers from delivery teams each quarter, so the board isn't a separate caste.
6. **Office hours.** Twice a week, 45 minutes, drop-in, no slides. Most questions die happily here.
7. **The ARB measures itself.** Median time to decision, percentage within SLA, and the number of decisions reopened.

```mermaid
flowchart TD
    IN["Team posts request<br/>in the ARB channel"]
    TRI{"Triage within<br/>1 working day"}
    OH["Office hours<br/>answer and done"]
    ADV["Advice within 3 days<br/>team decides"]
    RFC["RFC with comment period<br/>5 to 10 days"]
    DEC["ARB decides<br/>within 10 days"]
    ADR1["Team writes ADR<br/>consulted, not approved"]
    ADR2["ADR records ARB decision<br/>approver named"]
    LATE["SLA missed<br/>team may proceed"]
    IN --> TRI
    TRI -->|"Question"| OH
    TRI -->|"Two-way door"| ADV --> ADR1
    TRI -->|"One-way door"| RFC --> DEC --> ADR2
    ADV -.->|"No reply in time"| LATE --> ADR1
```

> **Ivory tower alert:** If the ARB's approval rate is 100%, it's a rubber stamp and should stop meeting. If it's below 70%, teams are bringing it ideas too late, or the ARB is designing systems for them. The healthy band is around 85–95% "accept, often with changes". Most of the value should be in the *changes*, delivered early.

**Worked example: one week of requests through the new flow.** Here's an illustrative week in month 4:

| Request | Triage (day 1) | Route | Outcome |
|---|---|---|---|
| "Can we use Redis for session cache in `quote-api`?" | Question | Office hours | Answered in 10 minutes, no ADR |
| Change the claims event schema (4 consumers) | Two-way door, cross-team | Advice in 3 days | Team writes MADR |
| Add a new primary store for card tokens | One-way door, PCI DSS | RFC, 10 days | ARB decides, Jagdish's Agree |
| Rename a shared API's base path | Two-way door | Advice missed SLA (reviewer ill) | Team proceeds on day 4, late note logged |

> **Boundary check:** "proceed if late" is for advice, not for every one-way door. A team can't proceed on a PCI DSS scope change because the board was slow; a formal Agree must still be given. What the board owes that team instead is an escalation to Sushant the day the SLA is missed.

**Edge cases and exceptions:**

- **The decision SLA and a 10-day RFC collide.** Ten working days from request can't also include an org-wide 10-day comment period plus triage. NexaCorp's charter counts the decision SLA from request, or from the RFC's closing date if that's later, and says so (see Template 4).
- **A team games triage by calling everything two-way.** Spot-check a sample of two-way calls each month. If one turns out to be a one-way door, fix the triage guidance, not just the team.

> **Mini-challenge:** in month 5 the ARB's dashboard shows 98% of requests within SLA, a median of 2 days to decision, and an approval rate of 100%. Gayatri is delighted. Should you be?

<details><summary>Answer</summary>

Only partly. Speed is fixed, but 100% approval is the rubber-stamp signal from the alert above: either reviews come too late to change anything, or the board has stopped saying anything uncomfortable. Look at the "accepted with changes" share and the decisions reopened within 12 months. If both are near zero, the board is fast and useless. You want fast *and* changing things early.

</details>

### The redesign, in Sushant's office

You take the redesign to Sushant and Gayatri together. Gayatri is sceptical.

> "So it's the same board with a nicer logo?"

You show her three numbers you'll commit to by the end of month 4:

| Measure | Old ARB (week 1) | Target (month 4) |
|---|---|---|
| Median time from request to decision | about 9 weeks | 5 working days or less |
| Share of requests answered within SLA | not measured | 90% or more |
| Share of decisions needing an ARB meeting | 100% | 20% or less |

And one promise: **if the ARB misses its SLA, the team proceeds.** The board carries the cost of its own slowness, not the product teams.

Gayatri reads it twice.

> "If you hit those, I'll say so at the leadership offsite. If you don't, I'll say that too."

Fair. Here's the rollout:

```mermaid
timeline
    title Decision system rollout at NexaCorp
    Month 2 week 3 : ADR-0001 merged in the architecture repo : Decision archaeology finds 41 decisions
    Month 2 week 4 : Backfill ADRs for the 10 most relitigated decisions : ADR-0007 on the policy ledger accepted
    Month 3 : ARB charter v1 with SLAs : Office hours start twice a week : RFC template live in GitHub Discussions
    Month 4 : RFC-012 payment consolidation decided : First ARB scorecard to Sushant and Gayatri
    Month 6 : ADR index linked from the capability map : Reopened decisions down to near zero
```

> **War story:** In the first month after the redesign, the ARB missed its SLA twice. Both times, the team proceeded, and both times the ARB wrote one line in the decision log: "Late: reviewer on leave, no cover." The third month it hit 100%, because the late notes were visible to every VP. Measuring yourself in public is the fastest way to get fast.

### The decision system: how it all connects

**In plain English:** a decision record is far more useful when you can get to it from the things people actually ask about: a capability, an application, a team, or a piece of work. Linking them turns a pile of documents into something you can query.

**The everyday analogy:** a family tree. One birth certificate tells you one fact. Join the certificates by "parent of" and "married to", and suddenly you can answer "who's my second cousin?" in a minute.

At this point you have four kinds of artefact: RFCs, ADRs, the ARB's decision log, and the work items that deliver each decision. They only become a *system* when they link to each other and to the things the business cares about: capabilities, applications and teams from [Chapter 2](#ea-capabilities).

```mermaid
erDiagram
    CAPABILITY ||--o{ APPLICATION : "is supported by"
    APPLICATION ||--o{ ADR : "is governed by"
    RFC ||--o{ ADR : "produces"
    ADR ||--o| ADR : "supersedes"
    ADR ||--o{ WORK_ITEM : "is delivered by"
    TEAM ||--o{ RFC : "drives"
    TEAM ||--o{ APPLICATION : "owns"
    ARB_REVIEW ||--o| ADR : "approves or advises"
    REPO ||--o{ ADR : "stores"
```

With those links you can answer questions that used to take a week of archaeology:

- "Which decisions govern the Payments capability?" Follow capability → application → ADR.
- "Why is the ledger on Hyperscale?" ADR-0007, with its context and the options rejected.
- "Is ADR-0007 still current?" Its status says Accepted, and no ADR supersedes it.
- "What delivered it?" The linked work items and pull requests.
- "Who should we ask?" The deciders listed in the ADR, or the team that owns the application now.

**Worked example: Jagdish's audit question, answered by following links.** In month 6 Jagdish needs every decision that touches card data, for the PCI DSS assessor:

1. Start at the capability map: **Payment processing** and **Tokenise card** ([Chapter 2](#ea-capabilities)).
2. Follow "is supported by" to the applications: `commerce-payments`, `payhub` and the two token vaults.
3. Follow "is governed by" to the ADRs: 0011 (payment commands), 0013 (consolidation) and two team-level ADRs on tokenisation.
4. Follow "is delivered by" to the work items, to show which decisions are already live.

> **Boundary check:** the system is only as complete as its weakest link. An ADR with no application tag is invisible to the capability query, so make the tag a required field in the ADR pull-request template. And none of this needs an expensive EA tool on day one; a CSV of application-to-ADR links answers most questions.

**Edge cases and exceptions:**

- **An application is renamed or split.** Old ADRs point at a name that no longer exists. Keep application IDs stable in the EA repository and link ADRs to IDs, not display names.
- **One ADR governs many applications.** Fine; that's what "one to many" is for. But if an ADR governs *everything*, it's a principle, and principles belong on [principle cards](#ea-what-is/h-template-1-architecture-principle-cards-eight-filled-in), not in the decision log.

> **Mini-challenge:** It's month 9. NexaCorp's EU expansion means the policy ledger now needs a read copy in a second region, and someone asks whether ADR-0007 is "wrong now". What do you do with ADR-0007?

<details><summary>Answer</summary>

Nothing, at first. Read its context and consequences. ADR-0007 recorded that Hyperscale gives read scale-out and geo-replication options but not multi-region writes, and that the ledger needed a single write region. A read copy in a second region is probably compatible, so the team writes a new, small ADR ("ADR-0024: Add a geo-replica of the policy ledger for EU reads") that *references* ADR-0007 without superseding it. Only if the requirement becomes multi-region *writes* is ADR-0007's core decision in question, and then a new ADR supersedes it with fresh context. The DR mechanics are in [System Design · Ch 11 · Multi-region and disaster recovery](#sd-multi-region).

</details>

## Boundaries, trade-offs and anti-patterns

### When to use it

ADRs are cheap enough to start on day one. The rest of the decision system should arrive as the organisation grows.

| Organisation stage | Signal | What to put in place |
|---|---|---|
| 1 team, under 10 engineers | Anyone has asked "why did we do this?" twice | ADRs in the repo, Nygard format. No RFCs, no ARB. |
| 3–8 teams, 20–60 engineers | Decisions start to cross team boundaries; new hires reopen settled questions | ADRs per repo plus a shared index; lightweight RFCs for cross-team changes; the advice process |
| 10–25 teams, 80–300 engineers (NexaCorp) | Duplicate services; platform choices affect everyone; regulators ask for evidence | Central decision repo, RFC process with closing dates, ARB with SLAs, DACI for one-way doors |
| 25+ teams, multiple business units | Several architecture functions; decisions conflict across divisions | Federated ARBs per domain, a thin enterprise ARB for cross-domain one-way doors, ADR links in the EA repository |
| Regulated (payments, insurance, health) at any size | Auditors ask "how was this decided, and by whom?" | MADR with deciders and dates; RAPID "Agree" for compliance; retention rules for records |

### When NOT to use it

- **Two-way doors.** Don't write an ADR for the choice of an assertion library. A PR description is enough.
- **A team of three in discovery.** If you're testing whether a product should exist at all, decisions change weekly. A running "decision log" bullet list in the README is fine; formal ADRs can come later.
- **Retroactive justification.** Don't write an ADR to make a decision you've already regretted look planned. Write a *new* ADR that records the change of mind honestly.
- **As a substitute for talking.** An RFC isn't a way to avoid a difficult conversation with Nitin. If two VPs disagree, the RFC surfaces it; a conversation resolves it.
- **In the middle of an incident.** Fix it. Write the ADR afterwards, if a lasting decision came out of it.

> **Ivory tower alert:** The surest sign that governance has gone too far is when teams write ADRs *for the ARB* rather than *for their future selves*. If ADRs are full of words like "aligned with strategic enterprise principles" and empty of real trade-offs, they've become compliance paperwork. Kill the template's mandatory sections until the documents get honest again.

### Hard boundaries and failure modes

| Failure mode | What it looks like | Why it happens | The fix |
|---|---|---|---|
| **ADR graveyard** | 200 ADRs, half outdated, statuses never updated | Writing is rewarded, maintenance isn't | Quarterly 30-minute status sweep per domain; supersede or deprecate in bulk |
| **ADR theatre** | ADRs written after the fact with no real options | ADRs required for compliance, not used for thinking | Require at least two genuine options and one real negative consequence |
| **Novel-length ADRs** | 12-page "ADRs" | Confusing ADRs with design docs | Two-page limit; long analysis goes in an RFC or design doc linked from the ADR |
| **RFC for everything** | Teams wait 10 days to rename a field | Fear of being blamed | Publish the decision tree; two-way doors skip RFCs |
| **Consensus trap** | RFCs never close because one person objects | No named decider | Every RFC names a decider and a closing date |
| **ARB as approval gate** | Nine-week queue; shadow decisions | Approval used where advice would do | Consult, don't approve, for two-way doors; SLAs with "proceed if late" |
| **Rubber-stamp ARB** | 100% approval, no changes requested | Reviews too late or too political | Review earlier; measure "accepted with changes" |
| **Decisions in chat** | "We agreed in the Teams thread" | Chat is easier than a PR | If it isn't merged, it isn't decided; link the thread from the ADR |
| **Edited history** | Accepted ADR's decision quietly changed | Embarrassment | Branch protection on `docs/adr`; supersede instead |
| **Orphan ADRs** | ADR accepted, never implemented | No link to delivery | Link each ADR to a work item; review "accepted but not delivered" monthly |

### How to choose

One rule covers almost every case:

> **Match the process to the door.** If a decision is easy to reverse, the team decides and writes, at most, a short ADR after seeking advice. If it's hard to reverse *and* crosses teams or touches regulated data, write an RFC with a closing date, name one decider, and record the outcome in an MADR-style ADR. Everything in between gets the advice process and an ADR. And every review has an SLA, because a slow "yes" costs nearly as much as a wrong one.

> **Mini-challenge:** a team of four building a new internal analytics tool asks whether they need RFCs and ARB reviews. Using the "When to use it" table and the door tree, what do you tell them?

<details><summary>Answer</summary>

ADRs in their own repo, Nygard format, for anything someone will later ask "why?" about. No RFCs and no ARB, unless one decision touches regulated data or a shared platform. If the tool reads customer data, that single decision gets an MADR with advice from Tanuja's data team. Everything else stays with the team.

</details>

## Templates and artefacts

Everything below is filled in with NexaCorp content so you can see what "good" looks like. Blank copy-paste versions of each live in [the template library](#ea-templates).

### Template 1: ADR-0007, complete

This is the record that ended the third Cosmos DB debate. It uses Nygard's five sections with MADR's options and scoring added, because it's a one-way door with real alternatives.

```markdown
# ADR-0007: Use Azure SQL Hyperscale for the policy ledger, not Cosmos DB

- **Status:** Accepted
- **Date:** Month 2, week 4
- **Deciders:** Principal architect (approver), Head of Platform Engineering, Policy team tech lead
- **Consulted:** Head of Data, CISO's office, Payments team, Finance systems
- **Informed:** All engineering via #eng-architecture
- **RFC:** RFC-009 (comments closed after 5 working days, 23 comments)
- **Supersedes:** none. Records a decision first made informally in year 1.

## Context

The policy ledger is NexaCorp's system of record for insurance policies,
premiums, endorsements and refunds for about 180,000 small-business customers
in the UK and EU. It is regulated data: auditors, the insurance regulator
and our own finance team query it.

Facts at the time of writing (volumes are illustrative):

- About 2.1 TB today, growing by about 70 GB a month. EU expansion is
  expected to roughly double the growth rate from quarter 3.
- Peak about 400 writes per second (month-end renewals), about 3,000 reads
  per second.
- Most business operations change several rows in one transaction: a
  mid-term endorsement updates the policy, writes a premium adjustment,
  and posts a ledger entry. These must succeed or fail together.
- Finance and the regulator need relational reporting: joins across
  policies, customers, premiums and claims, and ad hoc SQL during audits.
- Retention is seven years. Point-in-time restore is required by our
  recovery policy (RPO 5 minutes, RTO 1 hour).
- The ledger runs on Azure SQL Database Business Critical. At current
  growth it reaches the tier's storage ceiling in under two years, sooner
  after EU launch.
- 9 of the 11 engineers who maintain the ledger have deep SQL Server
  experience; 1 has production Cosmos DB experience.
- The question "should the ledger move to Cosmos DB?" has been debated
  three times in 18 months without a written outcome.

## Decision drivers

1. Multi-row transactional integrity (weight 25%)
2. Relational and audit reporting (15%)
3. Storage and throughput headroom for 5 years (15%)
4. Team skills and operability (15%)
5. Cost at forecast volumes, illustrative (10%)
6. Audit evidence and tamper-evidence (10%)
7. Reversibility and exit cost (10%)

## Considered options

- **A.** Azure SQL Database Hyperscale
- **B.** Azure Cosmos DB for NoSQL
- **C.** Stay on Azure SQL Database Business Critical and archive old years
- **D.** Azure Database for PostgreSQL flexible server

## Scoring (1 = poor, 5 = excellent)

| Driver (weight)        | A Hyperscale | B Cosmos DB | C Business Critical | D PostgreSQL |
|------------------------|:-----------:|:-----------:|:-------------------:|:------------:|
| Transactions (25)      | 5 | 2 | 5 | 5 |
| Reporting (15)         | 5 | 2 | 5 | 4 |
| Headroom (15)          | 4 | 5 | 2 | 3 |
| Skills (15)            | 5 | 2 | 5 | 2 |
| Cost, illustrative (10)| 3 | 3 | 2 | 4 |
| Audit evidence (10)    | 5 | 3 | 5 | 4 |
| Reversibility (10)     | 4 | 2 | 4 | 5 |
| **Weighted total**     | **4.55** | **2.65** | **4.15** | **3.90** |

## Decision

We will move the policy ledger from Azure SQL Database Business Critical to
Azure SQL Database Hyperscale, in one planned migration in quarter 3,
before EU launch.

We will not move the ledger to Cosmos DB. Cosmos DB remains our preferred
store for high-volume, single-entity, globally read data, such as quote
sessions and the product catalogue (see ADR-0004).

## Rationale

- Option B scores highest on headroom, but its transactions are scoped to a
  single logical partition. Our endorsement transaction touches policy,
  premium and ledger entities that do not share a natural partition key.
  We would have to redesign the business operation as a saga with
  compensation, for regulated money movements. That is a large, risky change
  for a problem we do not have yet.
- Option C keeps everything we like but only buys about 18 months; archiving
  old years would break seven-year audit queries.
- Option D is a strong, portable option, but re-skilling 9 engineers and
  migrating stored procedures costs more than the portability is worth today.
- Option A keeps the relational model, our skills and our tooling, and moves
  the storage ceiling well beyond our 5-year forecast. Check the current
  Hyperscale limits in the Microsoft Learn docs before each capacity review.

## Consequences

Good:

- Storage headroom well beyond the 5-year forecast; compute can scale
  separately from storage.
- Backups are snapshot-based, so restore time depends far less on database
  size than it does today.
- Read scale-out (named replicas) lets Finance reporting move off the
  primary.
- No application rewrite. The migration is a data and connection change.
- We can adopt Azure SQL's ledger table feature for tamper-evidence on
  premium postings (separate ADR, see ADR-0010).

Bad, and accepted:

- **No multi-region writes.** The ledger has one write region. EU read
  latency is handled by a geo-replica if needed. If NexaCorp ever needs
  multi-region writes for the ledger, this ADR must be superseded.
- Hyperscale cost is higher than Business Critical at today's size
  (illustrative +15–20%), lower than the cost of an emergency migration.
- Moving back from Hyperscale to other tiers has restrictions; treat this
  as a one-way door and check the current reverse-migration rules.
- The ledger remains a large shared database. Splitting it by bounded
  context is a separate, later decision (tracked in the tech-debt register,
  item TD-031).

Follow-up work:

- Azure Boards Epic 4412: Hyperscale migration, with a rehearsal in staging.
- Capacity review every 6 months against this ADR's assumptions.
- ADR-0010: Ledger tables for premium postings.

## Confirmation

- Azure Policy audits that ledger databases use the Hyperscale tier.
- The architecture review checklist asks "does this design add multi-row
  writes to Cosmos DB for regulated money?" for every new payments design.

## Links

- RFC-009 discussion thread
- System Design deep dives on storage engines and consistency (see below)
```

> 🔗 **Deep dive:** ADR-0007 decides at the enterprise level and links out for the engineering. The storage-engine mechanics behind it are covered in detail in [System Design · Ch 5 · SQL vs NoSQL and storage engines — 2. ACID vs BASE](#sd-storage-engines/h-2-acid-vs-base), [B-tree vs LSM-tree](#sd-storage-engines/h-b-tree-vs-lsm-tree) and [Taming Azure SQL for the ledger](#sd-storage-engines/h-taming-azure-sql-for-the-ledger). Cosmos DB's partition-scoped behaviour is in [System Design · Ch 4 · Replication, partitioning and sharding — Azure Cosmos DB: logical and physical partitions](#sd-replication-sharding/h-azure-cosmos-db-logical-and-physical-partitions) and [Services · Ch 3 · Who owns the data? — Designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo). Consistency trade-offs are in [System Design · Ch 7 · CAP, PACELC and consistency models — Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels).

> **Aha!** Look at what ADR-0007 does *not* say: it doesn't say "Cosmos DB is bad". It says Cosmos is the right tool for quote sessions and the catalogue, and the wrong tool for a multi-entity regulated ledger *at NexaCorp, now*. The staff engineer who started the third debate read it, replied "makes sense, I hadn't seen the endorsement transaction", and went to work on the quote-session service, on Cosmos DB.

> **Mini-challenge:** Saurabh argues that cost shouldn't count at all and reversibility should weigh 20%. Rescore ADR-0007. Does the decision change, and which drivers actually separate options A and C?

<details><summary>Answer</summary>

No. With cost at 0% and reversibility at 20%, A scores 4.65, C 4.35, D 4.00 and B 2.55. Look closer: A and C score the same on every driver except headroom (4 against 2) and cost (3 against 2). The whole A-versus-C choice rests on 0.3 points of headroom and 0.1 of cost. That's the sentence the rationale needs: "we're paying the Hyperscale premium for headroom". If anyone challenges the growth forecast, that's the one assumption to re-test, not the whole table.

</details>

### Template 2: an MADR-style ADR from an RFC

This is the record RFC-012 produced. It uses the MADR shape: problem, drivers, options, outcome, consequences, confirmation.

```markdown
# ADR-0013: Consolidate the two payment services into one Payments capability

- Status: Accepted
- Date: Month 4, week 2
- Deciders: Sushant Grover (CTO, approver)
- Agree (PCI DSS scope): Jagdish Naidu (CISO)
- Consulted: Nitin Ahluwalia, Mohit Chawla, Gayatri Khanna, Ankita Bhosale,
  principal architect
- Informed: All engineering, Customer Operations, Finance
- Source: RFC-012

## Context and problem statement

NexaCorp runs two payment services built in parallel in year 1:
commerce-payments (Commerce, Nitin's org) and payhub (SME, Mohit's team).
Between them and their satellites there are 14 microservices in the payments
area. Both take card and direct-debit payments; both are in PCI DSS scope;
both integrate with the same acquirer. New payment methods take about two
quarters because each must be built twice.

How should NexaCorp own and run payments from here?

## Decision drivers

- One place to add payment methods (product speed)
- Smaller PCI DSS scope (fewer systems handling card data)
- No customer-visible disruption during peak renewal season
- Clear team ownership (one stream-aligned team, Team Topologies)
- Illustrative run cost of duplicated infrastructure

## Considered options

1. Keep both, add a shared library for new payment methods
2. Consolidate into one Payments capability and team; migrate callers
   behind an anti-corruption layer using a strangler approach
3. Big-bang merge of both codebases into one repo in one quarter
4. Replace both with a bought payment orchestration platform (see the
   build-vs-buy review, Chapter 4)

## Decision outcome

Chosen option: **2, consolidate with a strangler migration**, because it is
the only option that shrinks PCI scope and removes duplicate work without a
risky big-bang cut-over. commerce-payments becomes the base; payhub callers
move behind an ACL over three quarters, after peak season.

### Consequences

- Good: one roadmap for payment methods; PCI scope shrinks from 9 of the
  14 payments services to an estimated 6; one on-call rota.
- Good: one team (Payments) owns the capability end to end.
- Bad: Mohit's team changes mission. They move to the new Billing &
  Collections stream; two engineers join Payments.
- Bad: for about three quarters NexaCorp runs both plus an ACL, which costs
  more before it costs less.
- Neutral: option 4 is revisited at the year-2 build-vs-buy review.

### Confirmation

- Quarterly: count of services in PCI scope (target 6 by end of year 1).
- Migration dashboard: share of payment traffic via the consolidated path.
- No new endpoints may be added to payhub (enforced via CODEOWNERS).

## More information

- RFC-012, its comment summary and the 31 comments
- Supersedes: none. Related: ADR-0007 (ledger), ADR-0011 (payment commands
  broker)
```

> 🔗 **Deep dive:** The migration mechanics are covered in detail in [Design Patterns · Ch 6 · Strangler fig, branch by abstraction and ACL — Pattern: Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer) and [Services · Ch 2 · Breaking the monolith — The distributed monolith: the worst of both worlds](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds). Why one team should own a capability comes back in [Chapter 2](#ea-capabilities), and option 4 is weighed properly in [Chapter 4](#ea-build-buy).

### Template 3: RFC-012, filled

```markdown
# RFC-012: Consolidate commerce-payments and payhub

| Field            | Value                                                  |
|------------------|--------------------------------------------------------|
| Driver           | Mohit Chawla (Engineering Manager, SME Payments)       |
| Approver         | Sushant Grover (CTO)                                   |
| Agree            | Jagdish Naidu (CISO), on PCI DSS scope only            |
| Contributors     | Nitin Ahluwalia, Ankita Bhosale, Gayatri Khanna, principal architect |
| Status           | Closed, accepted with changes, see ADR-0013            |
| Comment period   | Month 3 week 4 to month 4 week 1 (10 working days)     |
| Door type        | One-way (team ownership, data migration, PCI scope)    |

## 1. Summary (5 lines)

We run two payment services that do the same job. We propose one Payments
capability, owned by one team, built on commerce-payments, with payhub
callers moved behind an anti-corruption layer over three quarters. This
removes duplicate work on every new payment method and shrinks PCI scope.

## 2. Problem and evidence

- New payment methods: about 2 quarters each, built twice (last 3 methods).
- 14 microservices in payments; 9 handle or route card data (PCI scope).
- 2 on-call rotas, 2 acquirer integrations, 2 reconciliation jobs.
- Customer impact: SME customers cannot pay by the newest methods that
  Commerce customers already have.

## 3. Goals and non-goals

Goals: one roadmap; smaller PCI scope; no peak-season disruption.
Non-goals: changing the acquirer; re-platforming the ledger (see ADR-0007);
building a payment orchestration product.

## 4. Options

| Option | Summary | Pros | Cons |
|---|---|---|---|
| 1 Keep both + shared library | Share code, not services | Least disruption | Two services stay in PCI scope; library coupling |
| 2 Consolidate with strangler | One service, ACL for old callers | Shrinks scope; one team | 3 quarters of dual running |
| 3 Big-bang merge | One repo, one release | Fast on paper | High risk in a regulated money flow |
| 4 Buy orchestration platform | Vendor handles routing | Less to build | Lock-in; exit plan needed; see Ch 4 |

## 5. Recommendation

Option 2. commerce-payments is the base (better test coverage, already on the
paved road). payhub is frozen for new features from approval.

## 6. Migration outline

| Phase | When | What | Exit criterion |
|---|---|---|---|
| 0 | Month 4 | Freeze payhub features; ACL design | ACL contract approved |
| 1 | Quarter 3 | Move direct debits | 100% of DD traffic on new path |
| 2 | Quarter 4, after peak | Move cards | 100% card traffic; PCI scope re-assessed |
| 3 | Year 2, quarter 1 | Decommission payhub | Service deleted; data archived |

## 7. Risks

- Peak-season incidents: no card migration in the renewal peak.
- Team morale (Mohit's team): new mission agreed before announcement.
- Reconciliation drift: dual-run reconciliation report daily.

## 8. Open questions (closed in revision 2)

- Q: Does option 2 change the PCI assessment date? A (Jagdish): No; scope is
  re-assessed after phase 2.
- Q: When can Product launch the newest method for SME? A: End of phase 1.

## 9. Comment summary (written by the driver at close)

31 comments. Main concerns: peak timing (Nitin; resolved by moving cards
after peak), people impact (resolved by Billing & Collections mission),
vendor option (deferred to Ch 4 review). Accepted with changes.
```

> **Watch out!** Section 9, the comment summary, is the part people skip, and it's the part that prevents the fourth debate. When the next person says "did anyone think about peak season?", the answer is one click away: yes, Nitin did, and here's how it changed the plan.

### Template 4: the ARB charter with SLAs

```markdown
# NexaCorp Architecture Review Board: charter v1 (month 3)

## Purpose
Help teams make good decisions that are expensive to reverse, quickly,
and keep a record of them. The ARB exists to unblock, not to approve
everything.

## Scope
In scope (ARB decides, DACI approver named):
- One-way doors crossing two or more teams
- New primary data stores for regulated data (PCI, GDPR special categories)
- New platforms, languages or frameworks for org-wide use
- Exceptions to Azure Policy guardrails lasting more than 90 days

Advice only (team decides, ARB consulted):
- Two-way doors with cross-team effects
- Designs inside the paved road

Out of scope: anything a team can reverse within a sprint.

## Membership
- Chair: principal architect
- Domain architects: Payments, Policy and Claims, Data, Platform
- Rotating: 2 senior engineers from delivery teams, changed each quarter
- Standing guest when needed: CISO's office (Agree on compliance)

## Service levels
| Step                                | SLA              |
|-------------------------------------|------------------|
| Triage of a new request             | 1 working day    |
| Advice on a two-way door            | 3 working days   |
| RFC comment period                  | 5–10 working days|
| Decision on a one-way door          | 10 working days from request, or from the RFC close if later |
| Office hours                        | Tue and Thu, 45 minutes |
If an SLA is missed, the team may proceed on the advice given so far.
The ARB records the miss and the reason in the decision log.

## Inputs
A pull request or GitHub Discussion using the RFC or ADR template. No slides.

## Outputs
An ADR (Accepted or Rejected), merged, with deciders named.

## Measures (reported monthly to the CTO and VP Product)
- Median time to decision
- Share of requests within SLA
- Share needing a meeting
- Decisions reopened within 12 months

## Review
This charter is reviewed every 6 months. Changes go through an RFC.
```

### Template 5: the decision log index

The index is the front page of `docs/adr/README.md`, generated by tooling or kept by hand.

| ADR | Title | Status | Date | Domain | Deciders | Links |
|---|---|---|---|---|---|---|
| 0001 | Record architecture decisions | Accepted | Month 2 | All | Principal architect | — |
| 0002 | Azure Container Apps for stateless services | Accepted | Month 2 | Platform | Ankita Bhosale | Epic 4380 |
| 0003 | One identity provider: Microsoft Entra ID | Accepted | Month 2 | Security | Jagdish Naidu | Backfilled from year 1 |
| 0004 | Cosmos DB for quote sessions and catalogue | Accepted | Month 2 | Policy | Policy tech lead | Backfilled |
| 0005 | Azure Service Bus for internal commands | Superseded by 0011 | Month 2 | Integration | Principal architect | Backfilled |
| 0006 | Move the ledger to Cosmos DB | Rejected | Month 2 | Policy | Principal architect | RFC-009 |
| 0007 | Azure SQL Hyperscale for the policy ledger | Accepted | Month 2 | Policy | Principal architect | RFC-009, Epic 4412 |
| 0008 | React as the only new front-end framework | Proposed | Month 3 | Front end | Ankita Bhosale | RFC-010 |
| 0009 | AuthPilot evaluation paused | Deprecated | Month 3 | Security | Jagdish Naidu | Ch 4 |
| 0010 | Ledger tables for premium postings | Accepted | Month 3 | Policy | Policy tech lead | Epic 4413 |
| 0011 | Service Bus sessions for payment commands | Accepted | Month 3 | Payments | Nitin Ahluwalia | RFC-011 |
| 0013 | Consolidate the payment services | Accepted | Month 4 | Payments | Sushant Grover | RFC-012 |

> **Aha!** Notice ADR-0006: a *rejected* decision with its own number. Notice the gap at 0012: an ADR number withdrawn before merge is still never reused. And notice "Backfilled": you didn't wait for new decisions to start the log. You wrote records for the ten most relitigated old ones in month 2, honestly dated "Backfilled from year 1".

## The Microsoft and Azure ecosystem

None of this needs a new tool. It needs the tools NexaCorp already pays for, wired so that the right people see the right decision at the right time.

```mermaid
flowchart LR
    subgraph gh["GitHub"]
        DISC["GitHub Discussions<br/>RFC category"]
        PR["Pull request<br/>docs/adr"]
        CO["CODEOWNERS<br/>domain architects"]
        ACT["GitHub Actions<br/>ADR lint"]
    end
    subgraph ado["Azure DevOps"]
        BRD["Azure Boards<br/>Epic per decision"]
        WIKI["Wiki<br/>published from repo"]
    end
    EA["EA repository<br/>LeanIX or Ardoq"]
    POL["Azure Policy<br/>confirms decisions"]
    DISC -->|"RFC closes"| PR
    CO --> PR
    ACT --> PR
    PR -->|"AB links"| BRD
    PR --> WIKI
    PR -->|"ADR link per app"| EA
    PR -->|"guardrail where possible"| POL
```

### ADRs in GitHub or Azure Repos

**Folder and tooling.** Keep ADRs in `docs/adr` in the repo they govern, and cross-team ones in a central `architecture-decisions` repo. Nat Pryce's open-source **adr-tools** is a small set of shell scripts that handles numbering and superseding for you:

```bash
# one-off setup: creates docs/adr and ADR-0001 "Record architecture decisions"
adr init docs/adr

# new ADR, numbered automatically, opened in $EDITOR
adr new "Use Azure SQL Hyperscale for the policy ledger"

# new ADR that supersedes ADR-0007: updates the status line in BOTH files
adr new -s 7 "Add multi-region writes to the policy ledger"

# regenerate the index for docs/adr/README.md
adr generate toc > docs/adr/README.md
```

Other community tools render ADRs as a browsable site or work with MADR templates (log4brains is one). Check each project's current maintenance status before standardising on it.

**CODEOWNERS** routes ADR pull requests to the right reviewers automatically. In GitHub the file lives at `.github/CODEOWNERS`; turn on "require review from code owners" in branch protection or a ruleset:

```plaintext
# .github/CODEOWNERS (architecture-decisions repo)
/docs/adr/                     @nexacorp/architecture-board
/docs/adr/*payment*            @nexacorp/payments-architects @nexacorp/security-reviewers
/docs/adr/*ledger*             @nexacorp/policy-architects @nexacorp/data-platform
/docs/rfc/                     @nexacorp/architecture-board
```

In **Azure Repos**, the same effect comes from branch policies: "Automatically included reviewers" with a path filter such as `/docs/adr/*`, set as required. Check the current branch-policy options in the Azure DevOps docs.

**A pull request template** makes the door type explicit before anyone reviews:

```markdown
<!-- .github/pull_request_template.md (ADR section) -->
## Architecture decision?
- [ ] No architecture decision in this PR
- [ ] Two-way door: ADR added, team decides (advice sought from: ____ )
- [ ] One-way door: ADR added, RFC link: ____ , approver: ____

## If this PR adds or changes an ADR
- [ ] Status set (Proposed / Accepted / Rejected / Superseded)
- [ ] At least two options considered, with one honest negative consequence
- [ ] Linked work item: AB#____
- [ ] If superseding: old ADR's status updated in this PR
```

**A small CI check** stops the commonest mistakes (duplicate numbers, missing status, edited accepted decisions):

```yaml
# .github/workflows/adr-lint.yml
name: adr-lint
on:
  pull_request:
    paths: ["docs/adr/**"]
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - name: Unique numbers and a status line
        run: |
          dupes=$(ls docs/adr | grep -E '^[0-9]{4}-' | cut -c1-4 | sort | uniq -d)
          [ -z "$dupes" ] || { echo "Duplicate ADR numbers: $dupes"; exit 1; }
          for f in docs/adr/[0-9][0-9][0-9][0-9]-*.md; do
            grep -qiE '^\s*(#+\s*|-\s*)?\**status\b' "$f" || { echo "No status in $f"; exit 1; }
          done
      - name: Accepted decisions are append-only
        run: |
          base="${{ github.event.pull_request.base.sha }}"
          for f in $(git diff --name-only "$base" -- docs/adr); do
            if git show "$base:$f" 2>/dev/null | grep -iE -A2 '^\s*(#+\s*|-\s*)?\**status\b' | grep -qi 'accepted'; then
              if git diff "$base" -- "$f" | grep -E '^[-+]' | grep -vE '^(\+\+\+|---)' \
                 | grep -viE 'status|superseded by|links?|^[-+]\s*accepted\s*$' | grep -q .; then
                echo "::warning file=$f::Accepted ADR changed beyond status or links. Supersede instead?"
              fi
            fi
          done
```

The second step only warns. Typos and new links are allowed; the warning asks a human to look.

> **Boundary check:** tooling enforces shape, not judgement. The lint catches a missing status or an edited decision; it can't tell an honest consequence from a token one. And CODEOWNERS only *requires* review when branch protection or a ruleset says so (a worked GitHub ruleset is in [Agentic SDLC · SwiftLaunch: CODEOWNERS, a ruleset and a PR size check](#agentic-change-roi/h-1-swiftlaunch-codeowners-a-ruleset-and-a-pr-size-check-github)).

**Edge cases and exceptions:**

- **CODEOWNERS uses the last matching pattern.** A payment ADR matches both `/docs/adr/` and `/docs/adr/*payment*`, and only the later line applies, so the architecture board isn't a required reviewer on it. If you want both, list both teams on the later line.
- **Two status formats.** adr-tools writes `## Status` as a heading with the value on the next line; ADR-0007 uses a `- **Status:**` bullet. The lint above accepts both. A check that knows only one form fails every record written in the other.
- **Renaming an ADR file breaks inbound links.** The slug never changes; fix the title inside the file instead.

### RFCs in GitHub Discussions or Azure Boards

- **GitHub Discussions** works well for RFCs: create an "RFC" category and a discussion category form in `.github/DISCUSSION_TEMPLATE/` so every RFC starts with the same fields (driver, approver, door type, closing date). Threaded comments keep the debate in one place, and you can mark the decider's closing comment as the answer.
- **GitHub Projects** gives you an RFC board with a "Closes on" date field and columns for Draft, Open for comments, Deciding and Closed.
- **Azure Boards** suits organisations that live in Azure DevOps. A custom work item type (say "Architecture Decision") with fields for door type, approver and closing date can be added through an inherited process; check the current process-customisation docs. Link each ADR's pull request to its work item, and from GitHub use the `AB#1234` syntax in commit messages or PR descriptions once the Azure Boards app is connected.
- **Wiki.** Azure DevOps can publish a repo folder as a wiki ("publish code as wiki"), so `docs/adr` becomes browsable for people who never open a pull request, without becoming a second copy that drifts.

### Confirming decisions with guardrails

An ADR that says "ledger databases use Hyperscale" can be backed by an **Azure Policy** assignment with an `audit` effect on the database SKU, scoped to the ledger's resource group. A decision about "no public endpoints on data stores" can become a `deny`. Not every decision can be enforced as code, but the ones that can should say so in their Confirmation section. That bridge from decision to guardrail is the subject of [Chapter 7](#ea-governance), starting with [Azure Policy in plain English](#ea-governance/h-azure-policy-in-plain-english).

### Microsoft's own guidance and EA repositories

- The **Azure Well-Architected Framework** on Microsoft Learn includes guidance on keeping an architecture decision record as part of the architect's role; check the current page for its recommended fields.
- The **Cloud Adoption Framework**'s governance guidance assumes decisions are recorded and reviewed; use ADRs as the evidence trail.
- **EA repository tools** such as SAP LeanIX and Ardoq can typically link decisions or documents to applications and capabilities in their models. The exact feature set varies by product and plan, so check before you buy. The value is the link in the erDiagram above: capability → application → ADR.
- **Agents read ADRs too.** If teams use AI coding agents, ADRs in the repo become constraints the agent can be told to respect. See [Agentic SDLC · Ch 3 · Requirements and spec-driven development — ADRs: the decisions an agent must respect](#agentic-requirements/h-adrs-the-decisions-an-agent-must-respect).

> **Try this Monday:** Add the PR template section above to one repo, and a CODEOWNERS line for `docs/adr/`. Nothing else. Within a month you'll see which teams write decisions down and which don't, without having sent a single "please comply" email.

## War stories

> **War story: the auditor and ADR-0007.** In month 6, a SOC 2 auditor asked why NexaCorp's regulated policy data had no multi-region write capability, and whether that was a risk that had been considered. A year earlier the answer would have been a week of archaeology and a nervous email. This time Jagdish sent one link: ADR-0007, with the context, the four options, the explicit "no multi-region writes, accepted" consequence, the RPO and RTO it was designed for, and the names of who decided and when. The auditor noted it as evidence of a designed control. Jagdish forwarded the thread to you with one line: "Do this for everything that touches card data."

> **War story: sixty ADRs in a month.** In month 5 one team took ADRs to heart a little too hard. They wrote sixty in four weeks, including "Use camelCase for JSON fields" and "Prefer async methods". Nobody, including the team, could find the four that mattered. You didn't ban anything. You ran a 30-minute session with their tech lead using the one-way and two-way door tree, and they moved fifty-one of them to a `CONVENTIONS.md` file, deprecated three, and kept six. The lesson went into the ADR-0001 house rules: **"An ADR is for a decision someone might reasonably reverse. A convention is not a decision."**

> **War story: the RFC that never closed.** Before the closing-date rule, an RFC on API versioning sat open for eleven weeks. Two principal engineers disagreed, politely and at length, in 140 comments. Both were right about something. Nobody was named as the decider, so the default was the status quo, which was the worst of the options. When you introduced DACI, the RFC got an approver (Ankita, because the API gateway is a platform concern), a closing date five days out, and a decision on day five. The losing principal engineer wrote the ADR's "Consequences" section himself, including the risks he'd argued for. Disagree and commit works far better when the person who disagreed gets to write down what they warned about.

## Interview corner

These questions come up in principal and enterprise architect interviews. Fuller answers are in [Interview bank · Tier 1, ADRs, governance, capability maps and TOGAF](#ea-interview-tier1), with executive-level scenarios in [Tier 3](#ea-interview-tier3).

**Q1. What's an ADR, and what makes a good one?**

A short, numbered, immutable record of one architecturally significant decision: Title, Status, Context, Decision, Consequences, in Nygard's format. A good one states the context as facts at the time, lists the real options, says "we will" in active voice, and is honest about the negative consequences. It lives in the repo and goes through pull-request review. The test of quality is whether a stranger two years later can tell if the decision still holds.

**Q2. How do you decide which decisions need an ADR or an RFC?**

Sort by reversibility and blast radius. Two-way doors that one team can undo in a sprint need no ADR, or a short one. Decisions crossing teams get an ADR after the advice process. One-way doors that cross teams or touch regulated data get an RFC with a closing date, one named decider, and an MADR-style ADR. The process matches the door, so most decisions are fast.

**Q3. Do you believe in architecture review boards?**

Yes, for a narrow job: decisions that are expensive to undo and cross team boundaries. No, as a gate for everything. A good ARB is async-first, has SLAs and a "proceed if we're late" rule, gives advice rather than approval for reversible decisions, rotates delivery engineers onto the board, and publishes its own metrics. Compare the answer in [Services · Interview · Principal and architect — Q57](#services-interview-principal/h-q57-how-do-you-run-architecture-decisions-across-many-teams-do-you-believe-in-architecture-review-boards) and the board role-play in [Design Patterns · Interview · Principal — Q58](#dp-interview-principal/h-q58-you-chair-the-architecture-review-board-run-the-review-of-a-proposal-that-uses-every-fashionable-pattern-at-once).

**Q4. A VP says architecture is a bottleneck. What do you do in your first 30 days?**

Measure before defending: time from request to decision, share of requests that could have been two-way doors, and decisions reopened. Then cut the queue by moving reversible decisions to "consult, not approve", add SLAs with a proceed-if-late rule, start office hours, and publish the numbers to the VP every month. Invite them to judge you on those numbers. That's what happened with Gayatri, and it's the theme of [Chapter 10](#ea-leading-influence).

**Q5. How do you stop the same decision being relitigated?**

Record it with its context and its rejected options, including rejected ADRs with their own numbers. When someone reopens it, ask: "Which part of ADR-0007's context has changed?" If something has, write a new ADR that supersedes it. If nothing has, the conversation is over in five minutes rather than five weeks, and the newcomer learns where to look next time.

## Check your understanding

1. **What's the most valuable part of an ADR, and why?**

<details><summary>Answer</summary>

The bad consequences. "We accept no multi-region writes" shows the next person you knew the trade-off and chose anyway, which is what ends the next debate.

</details>

2. **ADR-0007 is Accepted. You've learned write volume is triple its assumption. Do you edit its context?**

<details><summary>Answer</summary>

No. Accepted records are immutable. Write a new ADR whose context says "ADR-0007 assumed X; we now see 3X", and supersede ADR-0007 only if the decision itself changes.

</details>

3. **What happens if an RFC has no closing date?**

<details><summary>Answer</summary>

It becomes a petition. The person with the most stamina wins, or it drifts for months and the status quo wins by default, as in the eleven-week API versioning RFC.

</details>

4. **The ARB missed its 3-day advice SLA on a two-way door. What happens?**

<details><summary>Answer</summary>

The team proceeds on the advice it has, and the ARB records the miss and the reason in the decision log. The cost of slowness lands on the board, not the team.

</details>

5. **Which would you choose for merging the two payment services: advice process or DACI with an Agree?**

<details><summary>Answer</summary>

DACI with a RAPID-style Agree for Jagdish on PCI DSS scope. It changes two teams' ownership and cardholder data scope, so it needs one named approver and a formal compliance sign-off.

</details>

## Key takeaways

- **Decisions without memory get made again at full price.** NexaCorp spent about 240 engineer-hours reaching the same database decision three times.
- **An ADR is a ship's log:** short, numbered, immutable, in the repo. Nygard's five sections cover most cases; MADR adds options, drivers and confirmation for the bigger ones.
- **Statuses are a lifecycle**: Proposed, Accepted, Rejected, Deprecated, Superseded. Never edit an accepted decision; supersede it.
- **Sort decisions into one-way and two-way doors first.** The door decides how much process a decision gets.
- **Write blamelessly**: forces, not faults; name what you gave up; write for the stranger.
- **RFCs are where you argue; ADRs are where you remember.** Every RFC has a closing date and one named decider.
- **Advice process by default, DACI for one-way doors, RAPID when compliance needs a formal Agree.** Consensus doesn't scale to 260 engineers.
- **An ARB should unblock:** async-first, SLAs with "proceed if late", consult rather than approve for reversible decisions, and public metrics.
- **Link it all**: RFC → ADR → work item → application → capability, so that "why?" takes one click.

## Sources

- Michael Nygard, "Documenting Architecture Decisions" (Cognitect blog, 2011).
- adr.github.io: the ADR community site, including MADR (Markdown Any Decision Records) and a list of ADR tooling.
- Nat Pryce, adr-tools (open source, GitHub).
- Andrew Harmel-Law, "Scaling the Practice of Architecture, Conversationally" (martinfowler.com, 2021), on the advice process for architecture.
- Jeff Bezos, 2015 Letter to Amazon Shareholders, on Type 1 and Type 2 decisions.
- The Open Group, The TOGAF Standard, 10th Edition (2022): architecture governance, the Architecture Board and Phase G, Implementation Governance.
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019).
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022), on RFCs, design documents and decision-making.
- Will Larson, *Staff Engineer: Leadership Beyond the Management Track* (2021), on writing design documents and decision records.
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018), and DORA research at dora.dev, on lightweight change approval and delivery performance.
- Thoughtworks Technology Radar, which has long recommended lightweight architecture decision records.
- Microsoft Learn: Azure Well-Architected Framework (architecture decision record guidance), Cloud Adoption Framework (governance), Azure Policy, Azure Repos branch policies, Azure Boards and GitHub integration, publishing a repo as a wiki.
- GitHub Docs: CODEOWNERS, branch protection and rulesets, Discussions and discussion category forms, Projects.
