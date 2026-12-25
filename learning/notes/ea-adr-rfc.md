---
title: Chapter 3 · Architecture decision records and RFC culture
track: Enterprise Architecture
date: 2026-12-02
summary: In month 2 NexaCorp argues about Cosmos DB vs Azure SQL for the third time, so you give the company a memory (ADRs in the repo), a way to think out loud (RFCs) and a review board that unblocks instead of queues.
---

A quiet kitchen, and a kettle that begins to hum. Then a laptop chimes three times in ten seconds. Somebody has asked a fair question, and it's the third time for the same one. After this chapter, you can write a decision down so that it stays decided, and discuss the big ones before you choose.

## Learning objectives

After reading this page, you'll be able to:

- Write a short architecture decision record.
- Explain the difference between an RFC and an ADR.
- Sort decisions into easy and hard to undo.
- Choose who decides, and by when.
- Run a review board that helps teams move.

## In short

If an organisation cannot remember its decisions, it will make them again and again. It pays the full price every time someone new arrives. Three small habits fix that:

- **Architecture decision records (ADRs).** A note of one to two pages in the repo (code store). It says what was decided, why, and what it costs. Michael Nygard's 2011 format has five parts: **Title, Status, Context, Decision, Consequences**. MADR is a fuller version that adds the options you considered and how you scored them.
- **RFCs (requests for comments).** A written proposal that people can comment on for a fixed time *before* a big decision. The RFC is the discussion. The ADR is the record of how it ended.
- **A review board that unblocks.** Most decisions do not need approval at all; they need *advice*. You keep formal approval only for the few one-way doors (choices that are very hard to undo). You set a time limit on every review, and you do the whole thing in writing first, without meetings.

By the end you will have:

- a complete, filled-in **ADR-0007** (Azure SQL Hyperscale for the policy ledger, not Cosmos DB);
- an **MADR-style ADR**;
- a filled **RFC-012** (joining the two payment services into one);
- an **ARB charter with SLAs** (the board's rules and promised response times);
- a **decision log index**;
- the GitHub and Azure DevOps setup that makes all of it a pull request and not a meeting.

> **Aha!** ADRs are not documentation. Documentation describes what the system *is*. An ADR describes why it *became* that way. You can never work that out from the code.

## Words you need

| Word | Simple meaning |
|---|---|
| ADR | A short record of one decision and why |
| MADR | A fuller ADR template that lists the options |
| RFC | A written proposal that people comment on |
| ARB | Architecture review board: the group that approves big designs |
| SLA | A promised time limit |
| Superseded | Replaced by a newer decision |
| Deprecated | No longer applies, and nothing replaces it |
| One-way door | A decision that is very hard to undo |
| Two-way door | A decision that is easy to undo |
| Relitigate | Argue again about something already decided |
| Spike | A short experiment to learn something |
| Ledger | The main record of money and policies |
| Trade-off | Getting one good thing by giving up another |
| Pull request | A proposed change that others review before it is added |

## The organisational crisis

It starts with one fair question from a good engineer. While you read, count the people who stop their own work to answer it.

### Month 2, Tuesday, 10:40: the third time

It is month 2 of your new job as NexaCorp's principal architect. You are in the third-floor kitchen, waiting for the kettle, when your laptop chimes three times in ten seconds. The preview reads *"Why is the ledger on SQL?"*, and the number of reactions under it is already going up.

A staff engineer (very senior engineer) who joined the Policy team three weeks ago has posted in the `#eng-architecture` Teams channel:

> "Quick one. Why is the policy ledger on Azure SQL? We're going to hit scale limits. Cosmos DB would give us throughput that grows as needed, and writes in several regions. Happy to run a spike."

It is a fair question from a good engineer. By lunchtime the thread has 140 replies. By the afternoon it has three groups:

- **The Cosmos group** quotes throughput numbers per partition (data slice) and a conference talk.
- **The SQL group** says "we decided this already" but cannot say when, who decided, or why.
- **The tired group** says "not this again" and mutes the channel.

Arjun is a brilliant but very direct senior engineer you have started mentoring. He sends you a private message:

> "This is the third time. We had this exact fight about eighteen months ago and again last spring. Same arguments, same people, same ending. Nobody wrote it down."

He is right. You look for the original decision. You find:

- a Teams chat from a year and a half ago between two people, one of whom has since left;
- a Confluence page called "Ledger DB thoughts" that stops in the middle of a sentence;
- a slide in a quarterly review that says "SQL for ledger ✅" with no reasons.

That is all. There were good reasons to keep NexaCorp's most regulated data on a relational database (transactions across many rows, audit reporting, restore to any point in time). Those reasons lived in one person's head, and that person now works somewhere else.

The real issue is not a database. If the spike goes ahead, two Policy engineers spend a month on it just before the EU launch. If it "succeeds", it starts a move of seven years of regulated history that nobody has costed.

If it fails, the fourth argument will happen as soon as the next confident new person arrives. The kettle switched off ten minutes ago. You have not noticed.

### What the third debate actually cost

You do the sums on a sticky note, because you will need them for Vikram:

| Item | First debate | Second debate | Third debate |
|---|---|---|---|
| People pulled in | 8 | 11 | 14 |
| Hours each (meetings, threads, spikes) | about 6 | about 7 | about 8 so far |
| Engineer-hours | about 48 | about 77 | about 112 |
| Outcome | "Stay on SQL" | "Stay on SQL" | Not yet decided |
| Written record | Teams chat | None | This thread |

That is roughly 240 engineer-hours, or six weeks of one engineer, spent to reach the same answer three times. And that is only one decision. When you ask around, people name a dozen more that "keep coming back":

- the message broker;
- the front-end framework;
- whether the two payment services should become one;
- the API gateway;
- how teams should get Azure subscriptions.

### The archaeology

You spend two days with Arjun doing decision archaeology (digging up old decisions). You list every important architecture decision anyone can remember from the last two years, and find where its reasons are written.

```mermaid
pie title Where 41 remembered decisions were recorded
    "Teams chats only" : 17
    "Email threads" : 7
    "Stale Confluence pages" : 6
    "Slides with no reasoning" : 2
    "Nowhere at all" : 9
```

Nine decisions had no record anywhere. Seventeen were only in chat. In theory you can search chat, but in practice it does not help. A chat thread has no status, no owner and no "this replaces that". You cannot even tell a joke from a ruling.

### Two failures, one root cause

On Thursday you meet Vikram, the CTO and your boss. That morning, Divya, the VP of Product, was in his office.

> "Divya says architecture is a bottleneck (the thing that slows everyone down). She talked about the old review board: nine weeks to get a design looked at. And now she sees the Policy team lose a week arguing about databases. She wants to know what architecture is *for*."

You tell him there are two failures, and they look like opposites:

1. **Decision amnesia (forgetting).** Decisions are not recorded, so people argue them again. Every new person, every reorganisation and every bad quarter opens them again.
2. **Decision bottleneck.** The old enterprise architecture team went too far the other way. It sent everything through a weekly architecture review board (ARB). The board approved designs in a meeting, kept no record a team could find later, and had a nine-week queue. So teams stopped asking. That is how NexaCorp got two payment services.

The root cause is the same: **NexaCorp has no system for making, recording and checking decisions again.** It has meetings and it has chat.

> **Watch out!** The tempting fix for forgetting is *more* control: "all decisions must go through the ARB." That makes the bottleneck worse. Teams go around it again, and you get forgetting plus a queue. The fix must be *lighter* than what is there now, not heavier.

Vikram gives you the task in one sentence:

> "Fix how we decide, not what we decide. And I want Divya to say architecture got faster."

## The framework in plain English

"Fix how we decide" is really five questions. What do we write down? When may we change it? Where do we argue? Who decides? And who looks at it before it's too late?

### An ADR is a ship's log, not a law book

**In plain English:** an ADR is a short note that says "we chose this, here is why, and here is what it costs us". It is saved where the next person will find it. Code shows *what* you built but never *why*. The why stops someone who was not there from undoing a good decision.

**The everyday analogy:** a ship's captain does not keep a log (diary) so the crew can obey it. The log exists so that if something goes wrong three weeks later, anyone can read *what was known, what was decided and why* at each moment. Nobody rewrites last Tuesday's entry because the weather changed; they write a new entry. But a ship's log records everything, minute by minute. An ADR records only the moments when you chose between real options. Nobody needs an entry for "engines still running".

An architecture decision record works in the same way. Michael Nygard described the format in his 2011 blog post "Documenting Architecture Decisions". It has five parts:

| Section | What goes in it | NexaCorp example (ADR-0007) |
|---|---|---|
| **Title** | A short noun phrase with a number. | "ADR-0007: Use Azure SQL Hyperscale for the policy ledger" |
| **Status** | Proposed, Accepted, Deprecated or Superseded. | Accepted |
| **Context** | The forces in play: facts, limits, pressures. Neutral, no opinions yet. | Ledger needs multi-row ACID (safe transactions), audit reporting, 7-year retention; current tier is near its storage limit. |
| **Decision** | What you will do, in direct words: "We will…". | "We will move the ledger to Azure SQL Hyperscale." |
| **Consequences** | Everything that follows, good *and* bad. | More room to grow and fast restore; no multi-region writes; Cosmos stays the choice for quote sessions. |

Nygard's main ideas are small and clear:

- **Short.** One or two pages. If it is longer, it is probably an RFC or a design document with the wrong name.
- **One decision per record.** Not "the payments architecture". One decision.
- **Numbered in order.** ADR-0007 is always ADR-0007, even after it is replaced.
- **Fixed once accepted.** You do not edit the decision. You write a new ADR that replaces it, and you mark the old one "Superseded by ADR-0019".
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

> **Aha!** The most valuable section is **Consequences**, and the most valuable part of it is the *bad* consequences. "We accept that the ledger cannot take writes in several regions" is the sentence that stops the fourth argument. The next person says "but Cosmos does multi-region writes". Then they find that you knew, thought about it, and chose anyway.

#### Worked example: the fourth newcomer meets ADR-0007

Now jump to month 3. A new person on the Claims team asks the same Cosmos DB question in the same channel. Arjun replies with one link.

The new person spends ten minutes on the Context and the scoring table. They find their real worry (EU growth may double the number of writes). They see that ADR-0007 already plans a capacity check every 6 months against its assumptions.

They add their worry to the next check. That is under 20 minutes of one person, compared with about 112 engineer-hours for the third argument. And the worry now has a date.

> **Boundary check:** an ADR stops people arguing again *without knowing the facts*. It does not stop change *based on new facts*. The situation may really have changed (volumes are three times bigger, a new law has arrived). Then the record should make it easy to reopen, with a new ADR that replaces it.
>
> And a record is only as good as its Context. "We chose SQL because it is better" ends no arguments at all.

**Edge cases and exceptions:**

- **The decision is older than your ADRs.** Write it now, labelled "Backfilled from year 1". Add the context you can still find, and a line about what you could not. A part record that is honest is better than a confident story that is not true.

### Nygard vs MADR: pick the lightest one that works

**In plain English:** both are templates for the same note. Nygard's is like a postcard: five headings, one page. MADR is like a form with extra boxes: the options you compared, what mattered when you compared them, and how you will check the decision is followed. Use the extra boxes only when there are real alternatives to show.

**The everyday analogy:** a shop receipt and a bill that lists every item. For a coffee, the receipt is enough. For a wedding party, the couple wants every line listed, because someone will ask later why the fish course cost so much. But a bill lists only what you bought. The most valuable lines in an MADR are the options you *did not* buy, and why.

MADR (first called "Markdown Architectural Decision Records", now usually "Markdown Any Decision Records") is a community template at adr.github.io. It keeps Nygard's idea and adds structure for decisions with real alternatives. Check the current MADR release for the exact section names; the general shape does not change:

| Nygard (2011) | MADR (richer variant) | When the extra matters |
|---|---|---|
| Title | Title | — |
| Status | Status, date, deciders, consulted, informed | When you need to show *who* was asked (audits, decisions across teams). |
| Context | Context and problem statement | — |
| — | **Decision drivers** | When people disagree about what matters most. |
| — | **Considered options** | When there were real alternatives, which is most of the time. |
| Decision | Decision outcome, with justification | — |
| Consequences | Consequences: good and bad | — |
| — | **Confirmation** | When you want a check that the decision is followed (a test, a policy, a review). |
| — | Pros and cons of each option | When the next person will ask "did you think about X?" |
| — | More information, links | Always useful. |

The house rule you set at NexaCorp:

- **Nygard** for small, local decisions that can be undone. Five headings, one page.
- **MADR** for anything with more than one serious option or more than one team affected.

**Worked example: one team, two decisions, two formats.** In month 2 the Policy team writes two records in the same week:

| | ADR-0004: Cosmos DB for quote sessions | ADR-0007: ledger on Hyperscale |
|---|---|---|
| Options seriously compared | One; it records a year-1 choice that nobody disagrees with | Four, A to D |
| Format | Nygard, five headings | MADR style: drivers, scoring, confirmation |
| Length | Under a page | About two pages |

"But ADR-0004 is a database too," says Arjun. "Shouldn't it get the long form?"

"How many options did the team seriously compare?" you ask.

"One. Nobody disagreed."

"Then *Considered options* has one line in it, and all the other boxes are empty routine. Use Nygard."

> **Boundary check:** a fuller template does not make a better decision. A scoring table can look more exact than it is: 4.55 against 4.15 looks clear, but people chose the weights. Show the weights before the scores. Treat a close result as the start of a discussion, not a final answer.

**Edge cases and exceptions:**

- **A Nygard ADR gets more options during review.** Change it to MADR in the same pull request. The number does not change.
- **Two repos use different templates.** That is fine if both have Status, Context, Decision and Consequences. Make the index and any lint (automatic format) check depend only on those four.

### The lifecycle: how a decision is born, lives and retires

**In plain English:** an ADR's status tells you whether to trust it today. A decision is proposed, then accepted or rejected. Later a newer one may replace it, or it may just stop mattering. The status line is the only part you may change after acceptance.

**The everyday analogy:** a library card for a book that has a newer edition. Nobody tears up the old card. They stamp it "see 3rd edition", so anyone who finds it is sent to the current one. But a library still lends the old edition, and you may no longer follow a superseded ADR. It is history, kept so you can see how you got here.

An ADR moves through a few states. Nygard named four. Most teams add **Rejected**, so that ideas you said no to are remembered too (half of the repeat arguments come from those).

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

1. **Proposed lives in a pull request.** While the PR is open, the ADR is a draft and comments are welcome. When it is merged, the status changes to Accepted (or Rejected) in the same commit.
2. **Accepted does not change.** You may fix a typing mistake or add a link. You may not change the decision or quietly rewrite the context. If the decision changes, you write a new ADR.
3. **Replacing works both ways.** The new ADR says "Supersedes ADR-0007". The old one gets a one-line status change: "Superseded by ADR-0019". Someone who finds the old record is always one click from the current truth.

"We know more now," says Sandeep. "Can't I just correct the old text?"

"Then nobody can see what we knew when we chose it," you say. "Write a new one. In the old one, you change a single line."

The worked example below does exactly that.

> **Watch out!** "Deprecated" and "Superseded" are not the same. **Superseded** means "a better decision replaced this one; read that". **Deprecated** means "this no longer applies, and nothing replaces it". An example is an ADR about a product NexaCorp has closed. If you mix them up, readers look for a replacement that does not exist.

**Worked example: how ADR-0005 became history.** ADR-0005 was written up in month 2 from an older choice. It said internal commands use Azure Service Bus. In month 3 the Payments team needed every command for one customer to be handled in order.

A plain queue with several consumers working at once does not promise that. Here is what happened:

1. RFC-011 proposes Service Bus sessions for payment commands, keyed by customer. Comments close after five working days.
2. Sandeep, as approver, accepts it.
3. One pull request adds ADR-0011. It states the whole rule again (Service Bus for internal commands) and adds sessions where order matters. Because it states everything again and does not just patch, it replaces ADR-0005 completely.
4. The same pull request changes one line in ADR-0005, to "Superseded by ADR-0011", and updates both rows of the index.

How the ordering itself works is in [Messaging · Service Bus — Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer).

> **Why Service Bus sessions, and not Event Hubs?** Event Hubs also keeps order for each customer, inside a partition. But a payment command is a job: it's done, it failed, or it must run again. Service Bus tracks that for each message and puts bad ones into a dead-letter queue. In a partition, your reader must decide if it stops or skips. **I'd change when** several teams want to read the same history again. [Duel in detail](#why-messaging/h-service-bus-or-kafka-and-event-hubs)

> **Boundary check:** the lifecycle tells you what the organisation *decided*, not what the systems *do*. An Accepted ADR that nobody built looks exactly like one that is live. For example, on the day ADR-0013 was accepted, both payment services were still running. That is why the Confirmation section and the link to delivery work matter, and why "accepted but not delivered" gets a monthly check.

**Edge cases and exceptions:**

- **A new ADR replaces only part of an old one.** Do not mark the old one Superseded. That sends readers away from the half that is still true. You can state the whole decision again in the new ADR and replace cleanly. Or keep both Accepted and add "Amended by ADR-0019 for X" as a link.
- **Two open pull requests both try to replace ADR-0007.** The second one to merge gets a conflict on ADR-0007's status line, and that is good. Make the authors talk before either one is merged.
- **A rejected idea comes back.** Sometimes good ideas are early. Write a new ADR that points to the rejected one and says what changed. Never change the old record from Rejected to Accepted.

### When an old rule now does harm

**In plain English:** a decision can be right on the day you make it and wrong years later. The facts it stood on have changed, but the rule is still there.

**The everyday example:** a house rule says "no phones upstairs", made when the children were six. At sixteen they do homework on their phones, so they read under the stairs and hide it.

A warning sign is a **workaround** (a way around the rule that people use to get work done). The workaround is often riskier than the thing the rule forbids, because nobody watches it.

Here is a way to reopen a rule without starting a fight:

1. **Read why it was made.** Find the record, or ask the author. Assume the reasons were good at the time.
2. **List what has changed.** Law, products, security features, cost and what the business needs.
3. **Show today's real risk.** Describe what people do now, and compare it with the new option.
4. **Talk to the author first, alone.** Ask for help with a changed situation. Don't surprise anybody in a meeting.
5. **Bring in the people who carry the risk,** such as security and legal, early.
6. **Write a new decision that replaces the old one.** Keep both records and link them.

For example, the new record might say: "Customer data may be stored in an approved service, with these controls." That is narrower and safer than simply deleting the old rule.

**When not to do this:** if the rule comes from a law or a contract, your team can't replace it. Ask what would allow a change.

**The mistake people make:** they argue that the old decision was foolish. The author then defends the past, and nobody discusses today.

### What deserves an ADR: one-way and two-way doors

**In plain English:** some decisions are cheap to undo and some are not. Sort them first. Then give each the amount of process it deserves: almost none for the cheap ones, real care for the expensive ones.

**The everyday analogy:** a haircut and a tattoo. Both change how you look. You will happily let a friend talk you into a new haircut on a Saturday, because it grows back in six weeks. A tattoo deserves a drawing, a night's sleep and a second opinion. But a haircut never turns into a tattoo, and a decision can, while you are not looking. For example, a new database with no data is a haircut. The same database after a year of regulated history is a tattoo.

Not every decision needs a record. If you ask for ADRs for everything, you will get 400 ADRs that nobody reads, and the important ones will be lost among them.

Jeff Bezos's 2015 letter to Amazon shareholders described two kinds of decision:

- **Type 1, one-way doors.** Very important, and hard or impossible to undo. Once you walk through, you cannot easily walk back. These deserve slow, careful thought.
- **Type 2, two-way doors.** Can be changed and undone. If you do not like what is on the other side, you walk back. Small groups or single people should make these quickly.

The architect's job is to sort decisions into the right door *before* deciding how much process they get. Most organisations get this wrong in both directions. They worry a lot over two-way doors (which library formats dates) and quickly approve one-way doors (the main data store for regulated data).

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

Look at the "Why" column. No reason there is "it's the better technology":

| Decision | Door | Why | Record |
|---|---|---|---|
| Main data store for the policy ledger | One-way | Moving regulated data with seven years of history is a project of several quarters. | MADR + RFC, ARB decides (ADR-0007) |
| Merging the two payment services | One-way | Org change, data migration, customer impact. | RFC-012, then ADR-0013 |
| Message broker for payment commands | One-way-ish | Every producer and consumer depends on it. | MADR + RFC |
| Moving one service from App Service to Container Apps | Two-way | Can be undone in a sprint; the platform team supports both. | Short ADR in the team's repo |
| Choosing a logging library inside one service | Two-way | Local, cheap to swap. | No ADR; the PR description |
| Adopting a sixth front-end framework | One-way for the org | Hiring, shared components, security fixes for years. | MADR, advice from the platform team; see [Chapter 5](#ea-tech-strategy) |

> **Aha!** Whether something can be undone is not a fact about the technology. It is a fact about *your* situation. Swapping a database for a new service with no data is a two-way door. Swapping the same database under seven years of regulated policy history is a one-way door. Ask "how hard is it for **us**, **now**, to undo?"

"Container Apps is my platform," says Ritu. "Shouldn't the board look at every move?"

"How long does it take to move one service back?" you ask.

"A sprint. We support both."

"Then the board has nothing to protect. The team decides, and writes half a page."

**Worked example: two NexaCorp decisions through the tree.**

| Question in the tree | Moving one service from App Service to Container Apps | Main data store for the policy ledger |
|---|---|---|
| Hard or costly to undo within 6 months? | No: the platform team supports both, and moving back takes a sprint | Yes: seven years of regulated history |
| Affects more than one team or a shared platform? | (not asked) | Yes: Finance, Data, Payments, Policy |
| Will someone ask why in a year? | Yes: someone always asks why one service is different | (not asked) |
| Result | Short Nygard ADR, the team decides | MADR plus RFC, the ARB decides |

> **Boundary check:** the door tree sorts a decision at one moment. It does not stop a hundred two-way doors adding up to a one-way one. Each team's "small" choice of database can still leave you with thirty databases (that is [Chapter 5](#ea-tech-strategy)). Sort a decision again whenever its data, users or dependants grow.

**Edge cases and exceptions:**

- **The door closes over time.** A feature flag store with no data is two-way. After a year of every team reading it, it is not. Add "check the door again" to the six-monthly review of any platform decision.
- **A two-way door with a one-way side effect.** Trying a new vendor SDK can be undone. Sending it customer data for the trial may not be. Sort by the part that is hardest to undo, not by the headline.

> **Mini-challenge:** Amit's team wants to change the library that turns data into JSON inside the payment service, to a faster one. Another team wants to change the *event schema* (the shape of the message) that payment sends to six consumers. Which needs an ADR, and what kind?

<details><summary>Answer</summary>

The library swap is a two-way door inside one service. No ADR is needed; a clear PR description is enough.

The event schema change affects six consumers. It is harder to undo, because every consumer must change at the same time, and it affects more than one team. It needs at least an MADR with advice from the consumer teams.

It probably also needs a short RFC, because the six consumers will need time to comment. The schema details are covered in [Messaging · Ch 10 · Schemas, testing and migration](#messaging-schemas).

</details>

### Writing blamelessly: the context is a time capsule

**In plain English:** write the record as a calm account of what you knew and what you gave up. Do not write it as a defence or an attack. People reopen decisions they do not trust, and they do not trust records that sound like spin.

**The everyday analogy:** an air-accident investigator's report. It never says "the pilot was careless". It says what the instruments showed, what the rules allowed and what happened next. The next crew can learn from it and nobody needs to defend themselves. But an investigator writes after the crash and knows the result. You write before the result is known. That is why the context must stay frozen as "what we knew then".

Most ADRs do not fail because they are missing. They fail because they are written like a sales talk or like a confession. A good ADR reads like a calm witness statement.

**Write the context as the facts at that time.** The next reader needs to know what you knew, not what you hoped. Then, when things change, they can tell if the decision is still right or just old.

| Instead of this | Write this |
|---|---|
| "Cosmos DB is wrong for us." | "At current volumes (about 400 writes per second at peak, illustrative), multi-document transactions across policies would need a single logical partition, which our access pattern cannot guarantee." |
| "The Commerce team built a duplicate service without asking." | "Two teams built payment services at the same time in year 1. At that time the review queue was nine weeks and there was no shared list of services being built." |
| "We had no choice." | "We considered four options. Two were ruled out by the regulatory reporting requirement. Of the remaining two, we chose…" |
| "This is the best practice." | "This trades X for Y. We accept Y because…" |

Three habits keep ADRs blameless:

1. **Describe forces, not faults.** "The queue was nine weeks" explains a duplicate service better than "Team X ignored the process". It also points at the system you can fix.
2. **Name what you gave up.** If the consequences have nothing bad in them, nobody will trust the good ones.
3. **Write for a stranger.** Assume the reader joins in two years, has never met anyone in the room, and is smart. Write each short form in full once. Link to sources.

> **Watch out!** Never edit an accepted ADR's context to look smarter later. If you learn something new, write it in the context of the *new* ADR: "ADR-0007 assumed write volume would stay under X. In year 2 it reached 3X, so…". This honest chain is what makes people trust the log.

**Worked example: rewriting the payhub sentence.** Arjun's first draft of the ADR-0013 context said: "SME Payments bypassed the review board and built payhub without approval." Amit's team would read that and be angry. They would be right. Here is the new version you agree together, and what changed:

| Draft | Rewrite | What changed |
|---|---|---|
| "bypassed the review board" | "the review queue was nine weeks at the time" | A fault became a force you can fix |
| "without approval" | "there was no shared catalogue of services in flight" | Names the missing system, not a missing good quality |
| (nothing on cost) | "each new payment method has since taken about two quarters, built twice" | Adds the result that justifies the decision |

> **Boundary check:** blameless does not mean unclear. You still name systems, numbers and dates, and you still record that a decision turned out wrong. You leave out judgement of people. Questions about behaviour belong in a people process, never in a repo that every engineer can read.

**Edge cases and exceptions:**

- **The honest context is commercially sensitive.** A vendor's price or a clause for ending a contract should not sit in a repo that every contractor can read. Write "a commercial limit (see the restricted procurement file, ref…)" and keep the detail where access is controlled.
- **The context includes a known security weakness.** Describe the risk at the level a defender needs ("this service is not yet behind the private endpoint pattern"). Never give the step-by-step that would help an attacker.

### ADRs live in the repo, next to the code they govern

**In plain English:** keep each decision record in the same repository as the code it is about. Then it is reviewed, versioned and found in the same way as the code.

**The everyday analogy:** a recipe card taped inside the spice cupboard, not filed in a folder in the attic. The cook sees it every time they reach for the cumin. When they change the recipe, they cross out the old card in front of everyone.

Wiki pages go out of date because nobody reviews them. For example, "Ledger DB thoughts" stops in the middle of a sentence, and nobody ever asked for the other half. Code goes out of date less quickly because every change goes through a pull request. So put ADRs where the code is:

```text
payments-platform/
  docs/adr/
    README.md          <- the index, generated or written by hand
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

Rules that save arguments later:

- **Number with four digits, with zeros in front**, so files sort properly: `0007-…md`.
- **File name = number + slug (short URL form) of the title.** The slug never changes, even if you improve the title.
- **ADR-0001 is always "Record architecture decisions"**: the decision to use ADRs at all. It sounds silly. It is the record new people read first, and it explains the house rules.
- **One place for each scope.** A decision about one service lives in that service's repo. A decision for several teams lives in a central `architecture-decisions` repo. The index in each repo links to the other.

Going from idea to record is just a pull request with the right reviewers:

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

> **Aha!** Merging a *rejected* ADR feels strange the first time. Do it anyway. "We considered moving the ledger to Cosmos DB in month 2 and said no, for these reasons" is exactly the record that would have saved NexaCorp three arguments.

> **Try this Monday:** Open your most important repo. Create `docs/adr/0001-record-architecture-decisions.md` with five headings. Then write ADR-0002 about a decision your team made in the last month that someone has already asked "why?" about. That is your first real one, and it will take 30 minutes.

**Worked example: "why is this service on Container Apps?"** In month 4 a new person joins Policy. They find that `quote-api` runs on Azure Container Apps, while two related services still run on App Service. Here is the trail they follow, without asking anyone:

1. `git log --follow` on the Container Apps Bicep file shows the commit that moved it, which mentions `AB#4380`.
2. The same pull request added `docs/adr/0002-use-azure-container-apps-for-stateless-services.md`.
3. ADR-0002's Consequences say the two App Service services stay where they are until their next big change, because they keep session state in their own memory.

> **Boundary check:** "in the repo" works when the people who need the record can read the repo. Auditors, product managers and other business units often cannot. Publish the folder as read-only (as a wiki, below) and do not copy it. A copy starts to differ on the day you make it.

**Edge cases and exceptions:**

- **The decision covers twenty repos.** Put it in the central `architecture-decisions` repo and add a one-line pointer ADR in the index of each affected repo. Never copy the full text into twenty places.
- **The repo is archived or deleted.** Its ADRs disappear with it. Before archiving, move any cross-team ADRs that still matter to the central repo, and leave a redirect line in the index.

### RFCs: thinking out loud before you decide

**In plain English:** an RFC is a written proposal you share *before* deciding, with a fixed date for comments. Everyone affected can have a say without a meeting, and it ends in a decision on a known day.

**The everyday analogy:** a building-plan notice tied to a lamppost. Your neighbour wants to make their house bigger. The council puts up the plans, says "comments by the 14th", and on the 15th a named officer decides. The quiet neighbour's letter counts as much as the loud one's, and the date stops the argument going on for ever. But the council is a neutral judge. In an RFC the author often belongs to the team that wants the result, so the person who decides must be someone who can say no.

An ADR records a decision. But big decisions need a place to be *argued* first, in writing. There, the quiet engineer in another time zone has the same voice as the loud one in the meeting room. That place is the **RFC**, a request for comments.

The name comes from the internet's own standards process, where RFCs have been published since 1969. In engineering organisations it means something lighter: a written proposal, open for comments for a fixed time, that ends in a decision.

"I've written the ADR for the payment merger," says Amit. "Nine pages. Comments are welcome!"

"Nine pages, and still open?" you say. "Then it's an RFC. The ADR comes after the decision, and it has two pages at most."

The row "Tense" is the quickest test:

| | RFC | ADR |
|---|---|---|
| Purpose | Explore and propose | Record the outcome |
| Tense | "We propose…" | "We will…" |
| Length | 3–10 pages | 1–2 pages |
| Life | Open, then closed | Permanent, only new entries are added |
| Changes | Edited freely while open | Does not change once accepted |
| Output | A decision | The memory of that decision |

Every RFC that ends in a decision produces at least one ADR. Not every ADR needs an RFC. Most are small enough to go straight to a pull request.

The RFC workflow has four stages:

1. **Draft.** The author (usually the team proposing the change) writes the problem, options and recommendation. They share it informally with two or three people to find clear gaps.
2. **Comment period.** The RFC is published with a fixed closing date: five working days for most, ten for changes across the whole organisation. Comments go in the document or the discussion thread, not in side chats.
3. **Decision.** On the closing date, the named decider decides: accept, accept with changes, or reject. They write a short summary of the comments and how each one was handled.
4. **ADR.** The result becomes an ADR (or several). The RFC is marked closed and links to them.

RFC-012 is the proposal to join NexaCorp's two payment services. Follow Sandeep's worry about the busy season. It changes the plan while the plan is still only text:

```mermaid
sequenceDiagram
    participant M as Amit
    participant Y as You
    participant N as Sandeep
    participant J as Sanjay
    participant A as ARB async channel
    participant G as Divya
    participant S as Vikram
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

> **Watch out!** An RFC with no closing date is only a request, not a process. Without a date, the person who can argue longest wins, and the RFC goes on for months. Put the closing date in the title if you must: "RFC-012 (comments close day 10)".

> **Ivory tower alert:** Your RFC template may be twelve pages long. It may ask for a cost model, a security review and a capacity plan before anyone may comment. Then you have built the nine-week queue again, as a document. The first draft is allowed to be rough. The *decision* needs care. The *discussion* needs to start early.

> **Boundary check:** an RFC buys better decisions with calendar time. Five to ten working days is cheap for a one-way door and silly for a two-way one. An RFC also cannot create agreement where interests really clash. For example, Sandeep wants to wait until the peak is over, and Divya wants a date now. The RFC makes the clash visible on time, and then a named decider has to choose.

**Edge cases and exceptions:**

- **Nobody comments.** Silence is not agreement. If the named reviewers for an affected team have not commented by day 3, the driver messages them directly. If they still say nothing, the decider records "no response from X" and goes ahead.
- **A very serious comment arrives the day after closing.** It may show a fact the decision depends on (a regulator's rule, say). Then reopen for a short, named extra period. If it is only a preference, add it to the record and move on.
- **The comment period hits a holiday or a busy peak.** Count working days, and do not open organisation-wide RFCs during the renewal peak or a two-week holiday. People cannot comment on a plan while they are busy keeping the service running.

### Who decides: the advice process, DACI and RAPID

**In plain English:** before any decision, agree *who* makes it. Most arguments that never end are really about who gets to decide, even when they sound like arguments about technology.

**The everyday analogy:** planning a wedding. The couple decides the place. They ask both families for advice and they listen, but they do not need a vote. The food company at the place has a real veto (right to say no), though. If the kitchen cannot feed 200, it does not matter how much everyone loves the barn. That is the advice process with one "Agree" role. But a wedding happens once, and an architecture decision lives on. So the record of who decided matters long after the day.

The most common reason decisions get argued again is not missing documentation. It is that nobody was clearly *the decider*, so everyone felt they had a veto. You need a model of decision rights (who may decide), and three are worth knowing.

**The advice process.** Anyone can make a decision, if they first ask for advice from (1) everyone really affected and (2) people with expert knowledge. For example, a team that changes the claims event schema asks its four consumers, and then decides alone.

"I gave them my advice," says Sandeep, "and they did something else."

"Did they write down why?" you ask.

"Yes. In the ADR. Very politely."

"Then it worked. They must *consider* your advice. They do not have to *follow* it."

The person who decides owns the result. The idea comes from the self-management movement in organisation design. Andrew Harmel-Law applied it to software architecture in "Scaling the Practice of Architecture, Conversationally" on martinfowler.com (2021).

It is the single most useful idea in this chapter.

**DACI.** A table of roles for one decision:

- **D**river: runs the process and writes the RFC.
- **A**pprover: the one person who decides.
- **C**ontributors: people whose input is needed.
- **I**nformed: people told the result.

**RAPID.** A model from management consulting with five roles:

- **R**ecommend;
- **A**gree (a formal veto, used for legal or regulatory sign-off);
- **P**erform;
- **I**nput;
- **D**ecide.

| Model | Who decides | Best for | Danger |
|---|---|---|---|
| Advice process | The person or team closest to the problem | Two-way doors, team decisions and most cross-team decisions | Advice not really asked for; "I asked, nobody replied" |
| DACI | One named approver | One-way doors that need one accountable owner | The approver becomes a bottleneck if used too much |
| RAPID | One named decider, with formal "Agree" vetoes | Decisions with legal or regulatory gates (PCI, GDPR) | Too many "Agree" roles becomes agreement by veto |
| Consensus | Everyone | Almost nothing at 260 engineers | The loudest or most stubborn person wins; decisions take months |

NexaCorp's rule has three parts. Use **the advice process by default**, and **DACI for one-way doors**. Use **RAPID only when Sanjay's team needs a formal Agree** (PCI DSS scope, GDPR lawful basis, AI governance).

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

> **Aha!** "Consult, not approve" is the phrase that changes the culture. For two-way doors, the architect is *consulted* (asked for advice), so their advice is heard and recorded, but the team decides. For one-way doors, a named person *approves*. Teams then find that 80% of decisions no longer need permission. They stop going around architecture and start inviting it in.

**Worked example: RFC-012's roles, in each model.**

| Role | Advice process | DACI | RAPID |
|---|---|---|---|
| Amit | Proposer, but it is not one team's decision | Driver | Recommend |
| Vikram | — | Approver | Decide |
| Sanjay | Advice giver | Contributor | Agree, on PCI DSS scope only |
| Sandeep, Ritu | Advice givers | Contributors | Input |
| Divya | Advice giver | Contributor | Input |

The advice process column shows the answer. RFC-012 changes which two teams own what, so no single team "closest to the problem" can own it. That makes it a DACI decision, with one RAPID-style Agree because card data is involved.

> **Boundary check:** a decision-rights model settles *who* decides, not whether they decide *well*. DACI with a distracted approver is just a slower queue. And "I posted it in a channel nobody reads" is not asking for advice.

**Edge cases and exceptions:**

- **The approver leaves in the middle of an RFC.** Name a new approver at the top of the RFC before the closing date, and record the change. An RFC with no decider ends with nothing changing, which is also a decision.
- **An Agree role vetoes for reasons outside its area.** Sanjay's Agree covers PCI DSS scope. If he objects to the migration timetable, that is Input, not a veto. Write the area of each Agree at the top of the RFC, as RFC-012 does.

### Architecture review boards: unblock, don't gatekeep

**In plain English:** a review board is a small group of experienced people who look at the few decisions that are expensive to undo. Its job is to make those decisions better and faster, and to stay out of the way of everything else. (To "gatekeep" is to control who may pass.)

**The everyday analogy:** the nurse at the door of a hospital emergency room. Most people who walk in do not need a senior doctor. They need a quick look, some advice and to be sent on. The nurse sorts them in minutes, and only the serious cases go to the specialist team. The old board made every patient, with a twisted ankle or chest pain, wait nine weeks for the same appointment. But patients cannot treat themselves, and most teams can make good two-way-door decisions alone. The board's advice helps; it is not an order.

That is the whole job. The problem is what a board often becomes.

The old NexaCorp ARB, as you found it in week 1:

- met every second Thursday for two hours;
- reviewed everything "significant", which was not defined, so teams sent everything or nothing;
- asked for a 40-slide pack;
- approved or rejected in the room;
- kept minutes (meeting notes) in a shared mailbox;
- had a nine-week queue.

You could guess the result. Teams either waited nine weeks or did not ask. Amit's team did not ask, and built a payment service. Sandeep's team had asked, was in the queue, and built one too while waiting.

Here is how that felt from a team's side:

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

And here is the new design you propose. Its principles fit on one card:

1. **Writing first.** Reviews happen in writing, in a pull request or discussion thread. The meeting is only for the hard cases.
2. **SLAs with time limits.** Every request gets triage (first sorting) within 1 working day and advice within 3. A decision on a one-way door comes within 10. If the ARB misses its time limit, the team may go ahead with the advice they have, and the ARB records why it was late.
3. **Consult, do not approve, for two-way doors.** The ARB gives advice. The team decides and writes the ADR.
4. **Approve only one-way doors**, and only those that cross team boundaries or touch regulated data.
5. **Changing membership.** Domain architects plus two senior engineers from delivery teams, who change each quarter. So the board is not a separate class of people.
6. **Office hours.** Twice a week, 45 minutes, anyone can drop in, no slides. Most questions are settled here.
7. **The ARB measures itself.** Median (middle) time to a decision, percentage within SLA, and the number of decisions reopened.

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

> **Ivory tower alert:** If the ARB approves 100%, it just stamps everything and should stop meeting. If it approves less than 70%, teams bring ideas too late, or the ARB is designing systems for them. The healthy range is around 85–95% "accept, often with changes". Most of the value should be in the *changes*, given early.

**Worked example: one week of requests through the new flow.** Here is an illustrative week in month 4:

| Request | Triage (day 1) | Route | Outcome |
|---|---|---|---|
| "Can we use Redis for session cache in `quote-api`?" | Question | Office hours | Answered in 10 minutes, no ADR |
| Change the claims event schema (4 consumers) | Two-way door, cross-team | Advice in 3 days | Team writes MADR |
| Add a new main store for card tokens | One-way door, PCI DSS | RFC, 10 days | ARB decides, Sanjay's Agree |
| Rename a shared API's base path | Two-way door | Advice missed SLA (reviewer ill) | Team goes ahead on day 4, late note logged |

> **Boundary check:** "go ahead if we are late" is for advice, not for every one-way door. A team cannot change PCI DSS scope just because the board was slow. A formal Agree must still be given. What the board owes that team is to raise it with Vikram on the day the time limit is missed.

**Edge cases and exceptions:**

- **The decision SLA and a 10-day RFC clash.** Ten working days from the request cannot also include a 10-day comment period for the whole organisation plus triage. NexaCorp's charter counts the decision SLA from the request, or from the RFC's closing date if that is later, and says so (see Template 4).
- **A team cheats triage by calling everything two-way.** Check a sample of two-way calls each month. If one turns out to be a one-way door, fix the triage guidance, not only the team.

> **Mini-challenge:** in month 5 the ARB's dashboard shows 98% of requests within SLA, a median of 2 days to a decision, and an approval rate of 100%. Divya is delighted. Should you be?

<details><summary>Answer</summary>

Only partly. The speed problem is fixed. But 100% approval is the warning sign from the alert above, that the board just stamps things. Either reviews come too late to change anything, or the board has stopped saying anything uncomfortable.

Look at the share "accepted with changes" and the number of decisions reopened within 12 months. If both are near zero, the board is fast and useless. You want it to be fast *and* to change things early.

</details>

### The redesign, in Vikram's office

You take the new design to Vikram and Divya together. Divya does not believe it yet.

> "So it's the same board with a nicer logo?"

You show her three numbers you promise to reach by the end of month 4:

| Measure | Old ARB (week 1) | Target (month 4) |
|---|---|---|
| Median time from request to decision | about 9 weeks | 5 working days or less |
| Share of requests answered within SLA | not measured | 90% or more |
| Share of decisions needing an ARB meeting | 100% | 20% or less |

And one promise: **if the ARB misses its SLA, the team goes ahead.** The board pays the cost of being slow, not the product teams.

Divya reads it twice.

> "If you hit those, I'll say so at the leadership offsite (meeting away from the office). If you don't, I'll say that too."

That is fair. Here is the rollout:

```mermaid
timeline
    title Decision system rollout at NexaCorp
    Month 2 week 3 : ADR-0001 merged in the architecture repo : Decision archaeology finds 41 decisions
    Month 2 week 4 : Backfill ADRs for the 10 most relitigated decisions : ADR-0007 on the policy ledger accepted
    Month 3 : ARB charter v1 with SLAs : Office hours start twice a week : RFC template live in GitHub Discussions
    Month 4 : RFC-012 payment consolidation decided : First ARB scorecard to Vikram and Divya
    Month 6 : ADR index linked from the capability map : Reopened decisions down to near zero
```

> **War story:** In the first month after the redesign, the ARB missed its SLA twice. Both times, the team went ahead. Both times the ARB wrote one line in the decision log: "Late: reviewer on leave, no cover." In the third month it hit 100%, because every VP could see the late notes. Measuring yourself in public is the fastest way to become fast.

### The decision system: how it all connects

**In plain English:** a decision record is much more useful when you can reach it from the things people actually ask about. These are a capability, an application, a team or a piece of work. For example, nobody asks for "ADR-0013". They ask why two teams are moving into one payment service. When you link them, you can search a pile of documents with questions.

**The everyday analogy:** a family tree. One birth certificate tells you one fact. Join the certificates by "parent of" and "married to", and suddenly you can answer "who is my second cousin?" in a minute.

At this point you have four kinds of document: RFCs, ADRs, the ARB's decision log, and the work items (tasks) that deliver each decision. They only become a *system* when they link to each other, and to the things the business cares about: capabilities, applications and teams from [Chapter 2](#ea-capabilities).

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

With those links you can answer questions that used to need a week of digging:

- "Which decisions govern the Payments capability?" Follow capability → application → ADR.
- "Why is the ledger on Hyperscale?" ADR-0007, with its context and the options rejected.
- "Is ADR-0007 still current?" Its status says Accepted, and no ADR replaces it.
- "What delivered it?" The linked work items and pull requests.
- "Who should we ask?" The deciders listed in the ADR, or the team that owns the application now.

**Worked example: Sanjay's audit question, answered by following links.** In month 6 Sanjay needs every decision that touches card data, for the PCI DSS assessor (outside checker):

1. Start at the capability map: **Payment processing** and **Tokenise card** ([Chapter 2](#ea-capabilities)).
2. Follow "is supported by" to the applications: `commerce-payments`, `payhub` and the two token vaults.
3. Follow "is governed by" to the ADRs: 0011 (payment commands), 0013 (consolidation) and two team ADRs on tokenisation.
4. Follow "is delivered by" to the work items, to show which decisions are already live.

> **Boundary check:** the system is only as complete as its weakest link. An ADR with no application tag cannot be found by the capability search. So make the tag a required field in the ADR pull-request template. And none of this needs an expensive EA tool on day one. A CSV (simple table file) of application-to-ADR links answers most questions.

**Edge cases and exceptions:**

- **An application is renamed or split.** Old ADRs point at a name that no longer exists. Keep application IDs the same in the EA repository, and link ADRs to IDs, not display names.
- **One ADR governs many applications.** That is fine; it is what "one to many" means. But if an ADR governs *everything*, it is a principle. Principles belong on [principle cards](#ea-what-is/h-template-1-architecture-principle-cards-eight-filled-in), not in the decision log.

> **Mini-challenge:** It is month 9. NexaCorp is growing in the EU, so the policy ledger now needs a read copy in a second region. Someone asks whether ADR-0007 is "wrong now". What do you do with ADR-0007?

<details><summary>Answer</summary>

Nothing, at first. Read its context and consequences. ADR-0007 recorded that Hyperscale can spread reads across copies and copy data to other regions, but cannot take writes in several regions. It also recorded that the ledger needed only one write region.

A read copy in a second region probably fits with that. So the team writes a new, small ADR ("ADR-0024: Add a geo-replica of the policy ledger for EU reads"). It *mentions* ADR-0007 but does not replace it.

ADR-0007's main decision is only in question if the need becomes *writes* in several regions. Then a new ADR replaces it, with new context. The DR (disaster recovery) details are in [System Design · Ch 11 · Multi-region and disaster recovery](#sd-multi-region).

</details>

## Boundaries, trade-offs and anti-patterns

Not every choice needs a document. Too much process brings back the nine-week queue, only with nicer templates.

**Think of it like this:** you don't write a contract to choose lunch. You do write one to buy a house.

> [!TIP]
> Match the process to the door. Choices that are easy to undo need very little of it.

### When to use it

ADRs are cheap enough to start on day one. The rest of the decision system should arrive as the organisation grows.

| Organisation stage | Signal | What to put in place |
|---|---|---|
| 1 team, under 10 engineers | Anyone has asked "why did we do this?" twice | ADRs in the repo, Nygard format. No RFCs, no ARB. |
| 3–8 teams, 20–60 engineers | Decisions start to cross team boundaries; new people reopen settled questions | ADRs per repo plus a shared index; simple RFCs for cross-team changes; the advice process |
| 10–25 teams, 80–300 engineers (NexaCorp) | Duplicate services; platform choices affect everyone; regulators ask for evidence | Central decision repo, RFC process with closing dates, ARB with SLAs, DACI for one-way doors |
| 25+ teams, several business units | Several architecture functions; decisions clash between divisions | Separate ARBs for each domain, a small enterprise ARB for cross-domain one-way doors, ADR links in the EA repository |
| Regulated (payments, insurance, health) at any size | Auditors ask "how was this decided, and by whom?" | MADR with deciders and dates; RAPID "Agree" for compliance; rules for how long to keep records |

### When NOT to use it

- **Two-way doors.** Do not write an ADR to choose a test assertion library. A PR description is enough.
- **A team of three still exploring.** If you are testing whether a product should exist at all, decisions change every week. A running "decision log" bullet list in the README is fine. Formal ADRs can come later.
- **Excuses after the fact.** Do not write an ADR to make a decision you already regret look planned. Write a *new* ADR that honestly records that you changed your mind.
- **Instead of talking.** An RFC is not a way to avoid a difficult talk with Sandeep. If two VPs disagree, the RFC brings it into view. A conversation solves it.
- **In the middle of an incident.** Fix the problem. Write the ADR afterwards, if a lasting decision came out of it.

> **Ivory tower alert:** The clearest sign that control has gone too far is when teams write ADRs *for the ARB* and not *for their future selves*. Some ADRs are full of words like "aligned with strategic enterprise principles" and have no real trade-offs. Then they are only compliance paperwork. Remove the template's required sections until the documents are honest again.

### Hard boundaries and failure modes

"Two hundred ADRs!" says Vikram. "That would look good in an audit."

"Only if they're up to date," says Sanjay. "If half of them are old, the auditor asks me: which half?"

Read the third column. Behind each failure, there is a reason that a sensible person had.

| Failure mode | What it looks like | Why it happens | The fix |
|---|---|---|---|
| **ADR graveyard** | 200 ADRs, half out of date, statuses never updated | People are rewarded for writing, not for keeping up to date | A 30-minute status check per domain each quarter; replace or deprecate many at once |
| **ADR theatre** | ADRs written after the fact with no real options | ADRs required for compliance, not used to think | Require at least two real options and one real bad consequence |
| **Novel-length ADRs** | 12-page "ADRs" | ADRs mixed up with design documents | Two-page limit; long analysis goes in an RFC or design document linked from the ADR |
| **RFC for everything** | Teams wait 10 days to rename a field | Fear of being blamed | Publish the decision tree; two-way doors skip RFCs |
| **Consensus trap** | RFCs never close because one person objects | No named decider | Every RFC names a decider and a closing date |
| **ARB as approval gate** | Nine-week queue; hidden decisions | Approval used where advice would be enough | Consult, do not approve, for two-way doors; SLAs with "proceed if late" |
| **Rubber-stamp ARB** | 100% approval, no changes asked for | Reviews too late or too political | Review earlier; measure "accepted with changes" |
| **Decisions in chat** | "We agreed in the Teams thread" | Chat is easier than a PR | If it is not merged, it is not decided; link the thread from the ADR |
| **Edited history** | An accepted ADR's decision is quietly changed | Embarrassment | Branch protection on `docs/adr`; replace instead |
| **Orphan ADRs** | ADR accepted, never built | No link to delivery | Link each ADR to a work item; check "accepted but not delivered" every month |

### How to choose

One rule covers almost every case:

> **Match the process to the door.** Suppose a decision is easy to undo. Then the team asks for advice, decides, and writes at most a short ADR.
>
> Suppose it is hard to undo *and* crosses teams or touches regulated data. Then write an RFC with a closing date, name one decider, and record the result in an MADR-style ADR.
>
> Everything in between gets the advice process and an ADR. And every review has an SLA, because a slow "yes" costs almost as much as a wrong one.

> **Mini-challenge:** a team of four building a new internal analytics tool asks if they need RFCs and ARB reviews. Using the "When to use it" table and the door tree, what do you tell them?

<details><summary>Answer</summary>

Use ADRs in their own repo, in Nygard format, for anything that someone will later ask "why?" about. No RFCs and no ARB, unless a decision touches regulated data or a shared platform. If the tool reads customer data, that one decision gets an MADR with advice from Nisha's data team. Everything else stays with the team.

</details>

## Templates and artefacts

Everything below is filled in with NexaCorp content, so you can see what "good" looks like. Blank copy-and-paste versions of each are in [the template library](#ea-templates).

### Template 1: ADR-0007, complete

This is the record that ended the third Cosmos DB argument. It uses Nygard's five sections, with MADR's options and scoring added, because it is a one-way door with real alternatives.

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

> 🔗 **Deep dive:** ADR-0007 decides at the enterprise level and links to other pages for the engineering. To learn how the storage engine works underneath, see [System Design · Ch 5 · SQL vs NoSQL and storage engines — 2. ACID vs BASE](#sd-storage-engines/h-2-acid-vs-base). Also see [B-tree vs LSM-tree](#sd-storage-engines/h-b-tree-vs-lsm-tree) and [Taming Azure SQL for the ledger](#sd-storage-engines/h-taming-azure-sql-for-the-ledger).
>
> Cosmos DB works only inside one partition. To learn how, see [System Design · Ch 4 · Replication, partitioning and sharding — Azure Cosmos DB: logical and physical partitions](#sd-replication-sharding/h-azure-cosmos-db-logical-and-physical-partitions) and [Services · Ch 3 · Who owns the data? — Designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo). For consistency trade-offs, see [System Design · Ch 7 · CAP, PACELC and consistency models — Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels).

> **Aha!** Look at what ADR-0007 does *not* say. It does not say "Cosmos DB is bad". It says Cosmos is the right tool for quote sessions and the catalogue. It is the wrong tool for a regulated ledger with many linked records *at NexaCorp, now*. The staff engineer who started the third argument read it. He replied "makes sense, I hadn't seen the endorsement (policy change) transaction", and went to work on the quote-session service, on Cosmos DB.

> **Mini-challenge:** Arjun argues that cost should not count at all, and that how easy it is to undo should count for 20%. Score ADR-0007 again. Does the decision change, and which drivers actually separate options A and C?

<details><summary>Answer</summary>

No. With cost at 0% and reversibility at 20%, A scores 4.65, C 4.35, D 4.00 and B 2.55.

Look closer. A and C score the same on every driver except headroom (room to grow: 4 against 2) and cost (3 against 2). The whole choice between A and C depends on 0.3 points of headroom and 0.1 of cost.

That is the sentence the reasoning needs: "we're paying the extra price of Hyperscale for headroom". If anyone questions the growth forecast, test that one assumption again, not the whole table.

</details>

### Template 2: an MADR-style ADR from an RFC

This is the record that RFC-012 produced. It uses the MADR shape: problem, drivers, options, outcome, consequences, confirmation.

```markdown
# ADR-0013: Consolidate the two payment services into one Payments capability

- Status: Accepted
- Date: Month 4, week 2
- Deciders: Vikram (CTO, approver)
- Agree (PCI DSS scope): Sanjay (CISO)
- Consulted: Sandeep, Amit, Divya, Ritu,
  principal architect
- Informed: All engineering, Customer Operations, Finance
- Source: RFC-012

## Context and problem statement

NexaCorp runs two payment services built in parallel in year 1:
commerce-payments (Commerce, Sandeep's org) and payhub (SME, Amit's team).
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
- Bad: Amit's team changes mission. They move to the new Billing &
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

> 🔗 **Deep dive:** To learn how the migration works in detail, see [Design Patterns · Ch 6 · Strangler fig, branch by abstraction and ACL — Pattern: Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer). Also see [Services · Ch 2 · Breaking the monolith — The distributed monolith: the worst of both worlds](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds). [Chapter 2](#ea-capabilities) explains again why one team should own a capability. [Chapter 4](#ea-build-buy) looks properly at option 4.

### Template 3: RFC-012, filled

```markdown
# RFC-012: Consolidate commerce-payments and payhub

| Field            | Value                                                  |
|------------------|--------------------------------------------------------|
| Driver           | Amit (Engineering Manager, SME Payments)               |
| Approver         | Vikram (CTO)                                           |
| Agree            | Sanjay (CISO), on PCI DSS scope only                   |
| Contributors     | Sandeep, Ritu, Divya, principal architect |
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
- Team morale (Amit's team): new mission agreed before announcement.
- Reconciliation drift: dual-run reconciliation report daily.

## 8. Open questions (closed in revision 2)

- Q: Does option 2 change the PCI assessment date? A (Sanjay): No; scope is
  re-assessed after phase 2.
- Q: When can Product launch the newest method for SME? A: End of phase 1.

## 9. Comment summary (written by the driver at close)

31 comments. Main concerns: peak timing (Sandeep; resolved by moving cards
after peak), people impact (resolved by Billing & Collections mission),
vendor option (deferred to Ch 4 review). Accepted with changes.
```

> **Watch out!** People skip Section 9, the comment summary. It is the part that prevents the fourth argument. The next person may say "did anyone think about the busy season?" The answer is one click away: yes, Sandeep did, and here is how it changed the plan.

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

The index is the front page of `docs/adr/README.md`. A tool can generate it, or you can write it by hand.

| ADR | Title | Status | Date | Domain | Deciders | Links |
|---|---|---|---|---|---|---|
| 0001 | Record architecture decisions | Accepted | Month 2 | All | Principal architect | — |
| 0002 | Azure Container Apps for stateless services | Accepted | Month 2 | Platform | Ritu | Epic 4380 |
| 0003 | One identity provider: Microsoft Entra ID | Accepted | Month 2 | Security | Sanjay | Backfilled from year 1 |
| 0004 | Cosmos DB for quote sessions and catalogue | Accepted | Month 2 | Policy | Policy tech lead | Backfilled |
| 0005 | Azure Service Bus for internal commands | Superseded by 0011 | Month 2 | Integration | Principal architect | Backfilled |
| 0006 | Move the ledger to Cosmos DB | Rejected | Month 2 | Policy | Principal architect | RFC-009 |
| 0007 | Azure SQL Hyperscale for the policy ledger | Accepted | Month 2 | Policy | Principal architect | RFC-009, Epic 4412 |
| 0008 | React as the only new front-end framework | Proposed | Month 3 | Front end | Ritu | RFC-010 |
| 0009 | AuthPilot evaluation paused | Deprecated | Month 3 | Security | Sanjay | Ch 4 |
| 0010 | Ledger tables for premium postings | Accepted | Month 3 | Policy | Policy tech lead | Epic 4413 |
| 0011 | Service Bus sessions for payment commands | Accepted | Month 3 | Payments | Sandeep | RFC-011 |
| 0013 | Consolidate the payment services | Accepted | Month 4 | Payments | Vikram | RFC-012 |

> **Aha!** Notice ADR-0006: a *rejected* decision with its own number. Notice the gap at 0012: an ADR number that was withdrawn before merging is still never used again. And notice "Backfilled": you did not wait for new decisions to start the log. In month 2 you wrote records for the ten old decisions that were argued most often, honestly marked "Backfilled from year 1".

## The Microsoft and Azure ecosystem

None of this needs a new tool. It needs the tools NexaCorp already pays for, set up so the right people see the right decision at the right time.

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

**Folder and tooling.** Keep ADRs in `docs/adr` in the repo they govern, and cross-team ones in a central `architecture-decisions` repo. Nat Pryce's open-source **adr-tools** is a small set of shell scripts that handles numbering and replacing for you:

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

Other community tools show ADRs as a website you can browse, or work with MADR templates (log4brains is one). Check whether each project is still maintained before you make it your standard.

**CODEOWNERS** (a file that names who must review which paths) sends ADR pull requests to the right reviewers automatically. In GitHub the file is at `.github/CODEOWNERS`. Turn on "require review from code owners" in branch protection or a ruleset:

```plaintext
# .github/CODEOWNERS (architecture-decisions repo)
/docs/adr/                     @nexacorp/architecture-board
/docs/adr/*payment*            @nexacorp/payments-architects @nexacorp/security-reviewers
/docs/adr/*ledger*             @nexacorp/policy-architects @nexacorp/data-platform
/docs/rfc/                     @nexacorp/architecture-board
```

In **Azure Repos**, branch policies do the same: "Automatically included reviewers" with a path filter such as `/docs/adr/*`, set as required. Check the current branch-policy options in the Azure DevOps docs.

**A pull request template** states the door type clearly before anyone reviews:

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

**A small CI check** (automatic check on each change) stops the most common mistakes (duplicate numbers, missing status, edited accepted decisions):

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

The second step only warns. Fixing typing mistakes and adding links is allowed; the warning asks a person to look.

> **Boundary check:** tools check the shape, not the judgement. The lint finds a missing status or an edited decision. It cannot tell an honest consequence from an empty one. And CODEOWNERS only *requires* review when branch protection or a ruleset says so. For a worked GitHub ruleset, see [Agentic SDLC · SwiftLaunch: CODEOWNERS, a ruleset and a PR size check](#agentic-change-roi/h-1-swiftlaunch-codeowners-a-ruleset-and-a-pr-size-check-github).

**Edge cases and exceptions:**

- **CODEOWNERS uses the last pattern that matches.** A payment ADR matches both `/docs/adr/` and `/docs/adr/*payment*`, and only the later line applies. So the architecture board is not a required reviewer on it. If you want both, list both teams on the later line.
- **Two status formats.** adr-tools writes `## Status` as a heading with the value on the next line. ADR-0007 uses a `- **Status:**` bullet. The lint above accepts both. A check that knows only one form fails every record written in the other.
- **Renaming an ADR file breaks links to it.** The slug never changes; fix the title inside the file instead.

### RFCs in GitHub Discussions or Azure Boards

- **GitHub Discussions** works well for RFCs. Create an "RFC" category and a discussion category form in `.github/DISCUSSION_TEMPLATE/`, so every RFC starts with the same fields (driver, approver, door type, closing date). Threaded comments keep the discussion in one place, and you can mark the decider's closing comment as the answer.
- **GitHub Projects** gives you an RFC board with a "Closes on" date field and columns for Draft, Open for comments, Deciding and Closed.
- **Azure Boards** suits organisations that work mainly in Azure DevOps. You can add a custom work item type (say "Architecture Decision") with fields for door type, approver and closing date, through an inherited process. Check the current process-customisation docs. Link each ADR's pull request to its work item. From GitHub, use the `AB#1234` form in commit messages or PR descriptions once the Azure Boards app is connected.
- **Wiki.** Azure DevOps can publish a repo folder as a wiki ("publish code as wiki"). Then people who never open a pull request can browse `docs/adr`, without a second copy that goes out of date.

### Confirming decisions with guardrails

An ADR may say "ledger databases use Hyperscale". You can support it with an **Azure Policy** assignment with an `audit` effect on the database SKU (service tier). Scope it to the ledger's resource group. A decision about "no public endpoints on data stores" can become a `deny`.

Not every decision can be enforced as code. For example, no policy can check whether a team really asked for advice. The ones that can should say so in their Confirmation section. This link from decision to guardrail (automatic safety rule) is the subject of [Chapter 7](#ea-governance), starting with [Azure Policy in plain English](#ea-governance/h-azure-policy-in-plain-english).

### Microsoft's own guidance and EA repositories

- The **Azure Well-Architected Framework** on Microsoft Learn includes advice on keeping an architecture decision record as part of the architect's role. Check the current page for its recommended fields.
- The **Cloud Adoption Framework**'s governance guidance expects decisions to be recorded and reviewed. Use ADRs as the trail of evidence.
- **EA repository tools** such as SAP LeanIX and Ardoq can usually link decisions or documents to applications and capabilities in their models. The exact features differ by product and plan, so check before you buy. The value is the link in the diagram above: capability → application → ADR.
- **AI agents read ADRs too.** If teams use AI coding agents, ADRs in the repo become rules the agent can be told to follow. See [Agentic SDLC · Ch 3 · Requirements and spec-driven development — ADRs: the decisions an agent must respect](#agentic-requirements/h-adrs-the-decisions-an-agent-must-respect).

> **Try this Monday:** Add the PR template section above to one repo, and a CODEOWNERS line for `docs/adr/`. Nothing else. Within a month you will see which teams write decisions down and which do not, without sending one "please comply" email.

## War stories

A question from outside, a team with too much energy, and a very polite argument. In each story, look for the one line of text that was missing or was there.

> [!IMPORTANT]
> Don't edit an accepted decision. Write a new one that replaces it, so the history stays true.

> **War story: the auditor and ADR-0007.** In month 6, a SOC 2 auditor asked why NexaCorp's regulated policy data could not take writes in several regions. The auditor also asked whether anyone had thought about that risk. A year earlier, the answer would have been a week of digging and a nervous email.
>
> This time Sanjay sent one link: ADR-0007. It had the context, the four options and the clear consequence "no multi-region writes, accepted". It had the RPO and RTO (how much data loss and downtime are allowed) it was designed for. It said who decided and when.
>
> The auditor noted it as evidence of a control designed on purpose. Sanjay forwarded the thread to you with one line: "Do this for everything that touches card data."

> **War story: sixty ADRs in a month.** In month 5 one team took ADRs a little too seriously. They wrote sixty in four weeks, including "Use camelCase for JSON fields" and "Prefer async methods". Nobody, not even the team, could find the few that mattered. You did not ban anything. You ran a 30-minute session with their tech lead using the one-way and two-way door tree. They moved fifty-one of them to a `CONVENTIONS.md` file, deprecated three, and kept six. The lesson went into the ADR-0001 house rules: **"An ADR is for a decision someone might reasonably reverse. A convention is not a decision."** (A convention is just an agreed habit.)

> **War story: the RFC that never closed.** Before the closing-date rule, an RFC on API versioning stayed open for eleven weeks. Two principal engineers disagreed, politely and at great length, in 140 comments. Both were right about something. Nobody was named as the decider, so nothing changed, which was the worst option.
>
> When you introduced DACI, the RFC got an approver (Ritu, because the API gateway is a platform matter). It got a closing date five days later, and a decision on day five. The principal engineer who lost wrote the ADR's "Consequences" section himself, including the risks he had argued about. "Disagree and commit" works far better when the person who disagreed can write down what they warned about.

## Interview corner

Say each answer aloud once. If it sounds like a definition, add a decision from your own work that somebody argued about twice.

These questions come up in interviews for principal and enterprise architect roles. Fuller answers are in [Interview bank · Tier 1, ADRs, governance, capability maps and TOGAF](#ea-interview-tier1), with executive-level scenarios in [Tier 3](#ea-interview-tier3).

**Q1. What is an ADR, and what makes a good one?**

It is a short, numbered record of one important architecture decision, which does not change once accepted. In Nygard's format it has Title, Status, Context, Decision, Consequences. A good one states the context as facts at the time, lists the real options, says "we will" in direct words, and is honest about the bad consequences.

It lives in the repo and goes through pull-request review. The test of quality: can a stranger tell, two years later, if the decision still holds?

**Q2. How do you decide which decisions need an ADR or an RFC?**

Sort by how easy it is to undo and how far the damage could spread. Two-way doors that one team can undo in a sprint need no ADR, or a short one. Decisions that cross teams get an ADR after the advice process.

One-way doors that cross teams or touch regulated data get an RFC with a closing date, one named decider, and an MADR-style ADR. The process matches the door, so most decisions are fast.

**Q3. Do you believe in architecture review boards?**

Yes, for a narrow job: decisions that are expensive to undo and cross team boundaries. No, as a gate for everything. A good ARB works in writing first.

It has SLAs and a "go ahead if we are late" rule. It gives advice, not approval, for decisions that can be undone. It brings delivery engineers onto the board in turns, and it publishes its own numbers.

Compare the answer in [Services · Interview · Principal and architect — Q57](#services-interview-principal/h-q57-how-do-you-run-architecture-decisions-across-many-teams-do-you-believe-in-architecture-review-boards) and the board role-play in [Design Patterns · Interview · Principal — Q58](#dp-interview-principal/h-q58-you-chair-the-architecture-review-board-run-the-review-of-a-proposal-that-uses-every-fashionable-pattern-at-once).

**Q4. A VP says architecture is a bottleneck. What do you do in your first 30 days?**

I measure before I defend. I look at the time from request to decision, the share of requests that could have been two-way doors, and the decisions that were reopened. Then I cut the queue.

Decisions that can be undone move to "consult, not approve". I add SLAs with a "go ahead if late" rule, start office hours, and publish the numbers to the VP every month. I invite them to judge me on those numbers.

That is what happened with Divya, and it is the theme of [Chapter 10](#ea-leading-influence).

**Q5. How do you stop the same decision being argued again?**

Record it with its context and its rejected options, including rejected ADRs with their own numbers. When someone reopens it, ask: "Which part of ADR-0007's context has changed?" If something has, write a new ADR that replaces it.

If nothing has, the talk is over in five minutes and not five weeks, and the new person learns where to look next time.

## Check your understanding

1. **What is the most valuable part of an ADR, and why?**

<details><summary>Answer</summary>

The bad consequences. "We accept no multi-region writes" shows the next person that you knew the trade-off and chose it anyway. That is what ends the next argument.

</details>

2. **ADR-0007 is Accepted. You learn that write volume is three times what it assumed. Do you edit its context?**

<details><summary>Answer</summary>

No. Accepted records do not change. Write a new ADR whose context says "ADR-0007 assumed X; we now see 3X". Replace ADR-0007 only if the decision itself changes.

</details>

3. **What happens if an RFC has no closing date?**

<details><summary>Answer</summary>

It becomes only a request. The person who can argue longest wins, or it goes on for months and nothing changes, as in the eleven-week API versioning RFC.

</details>

4. **The ARB missed its 3-day advice SLA on a two-way door. What happens?**

<details><summary>Answer</summary>

The team goes ahead with the advice it has. The ARB records the miss and the reason in the decision log. The board pays the cost of being slow, not the team.

</details>

5. **Which would you choose for merging the two payment services: advice process or DACI with an Agree?**

<details><summary>Answer</summary>

DACI with a RAPID-style Agree for Sanjay on PCI DSS scope. The change affects two teams' ownership and the scope of cardholder data. So it needs one named approver and a formal compliance sign-off.

</details>

## Key takeaways

- **Decisions that are forgotten get made again at full price.** NexaCorp spent about 240 engineer-hours reaching the same database decision three times.
- **An ADR is a ship's log:** short, numbered, never edited, in the repo. Nygard's five sections cover most cases. MADR adds options, drivers and confirmation for bigger ones.
- **Statuses are a lifecycle**: Proposed, Accepted, Rejected, Deprecated, Superseded. Never edit an accepted decision; replace it.
- **Sort decisions into one-way and two-way doors first.** The door decides how much process a decision gets.
- **Write without blame**: forces, not faults; name what you gave up; write for a stranger.
- **RFCs are where you argue; ADRs are where you remember.** Every RFC has a closing date and one named decider.
- **Advice process by default, DACI for one-way doors, RAPID when compliance needs a formal Agree.** Consensus does not work with 260 engineers.
- **An ARB should unblock:** written work first, SLAs with "proceed if late", advice and not approval for decisions that can be undone, and public numbers.
- **Link it all**: RFC → ADR → work item → application → capability, so that "why?" takes one click.

## Next steps

- [Chapter 4 · Build vs buy vs open source](#ea-build-buy)
- [The template library](#ea-templates)

## Sources

- Michael Nygard, "Documenting Architecture Decisions" (Cognitect blog, 2011).
- adr.github.io: the ADR community site, including MADR (Markdown Any Decision Records) and a list of ADR tools.
- Nat Pryce, adr-tools (open source, GitHub).
- Andrew Harmel-Law, "Scaling the Practice of Architecture, Conversationally" (martinfowler.com, 2021), on the advice process for architecture.
- Jeff Bezos, 2015 Letter to Amazon Shareholders, on Type 1 and Type 2 decisions.
- The Open Group, The TOGAF Standard, 10th Edition (2022): architecture governance, the Architecture Board and Phase G, Implementation Governance.
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019).
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022), on RFCs, design documents and decision-making.
- Will Larson, *Staff Engineer: Leadership Beyond the Management Track* (2021), on writing design documents and decision records.
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018), and DORA research at dora.dev, on light change approval and delivery performance.
- Thoughtworks Technology Radar, which has long recommended lightweight architecture decision records.
- Microsoft Learn: Azure Well-Architected Framework (architecture decision record guidance), Cloud Adoption Framework (governance). Also Azure Policy, Azure Repos branch policies, Azure Boards and GitHub integration, publishing a repo as a wiki.
- GitHub Docs: CODEOWNERS, branch protection and rulesets, Discussions and discussion category forms, Projects.
