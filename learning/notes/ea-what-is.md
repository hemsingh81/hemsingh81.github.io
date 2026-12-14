---
title: Chapter 1 · What enterprise architecture actually is
track: Enterprise Architecture
date: 2026-12-02
summary: What an enterprise architect really does compared with solution and technical architects and staff engineers, why modern EA is enablement rather than control, TOGAF in plain English with a keep, adapt or throw away verdict, NexaCorp's eight architecture principles, the three EA operating models and how to prove EA is worth paying for.
---

## In short

**Enterprise architecture (EA)** is the practice of helping a whole organisation make technology decisions that add up. A solution architect makes one system work. An enterprise architect makes 22 teams' systems work *together*, makes them cheap enough and safe enough to run, and keeps them pointed at the business strategy.

Done badly, EA is an ivory tower: a 40-page document nobody reads, a review board with a nine-week queue, and engineers who quietly route around it. Done well, it's mostly invisible. It shows up as **paved roads** that make the right thing the easy thing, **guardrails** that stop the dangerous thing automatically, and **decision support** that turns a three-month argument into a one-page record in a week.

This chapter covers six things:

- the four architecture roles and how they differ;
- enablement versus control;
- TOGAF in plain English, with what to keep, adapt and throw away in an agile cloud company;
- NexaCorp's eight architecture principles;
- the three EA operating models and when to use each;
- how to measure whether EA is worth its salary.

It ends with three templates you can copy on Monday: principle cards, an EA charter and a 90-day plan.

## The organisational crisis

### Monday, week 1: the promotion

The email from **Sushant Grover**, the CTO, arrived at 07:52. It was two lines long.

*"Congratulations, you're NexaCorp's Principal / Enterprise Architect from today. Come and see me at 10. Bring coffee, not slides."*

NexaCorp sells insurance and payments to small businesses across the UK and EU. A café owner can insure her shop, take card payments and get paid out the next morning, all from one app. Accountants and brokers resell the products through a partner portal. The company has about **900 staff**, about **260 engineers** in **22 teams**, and it's growing fast enough that nobody has had time to tidy up.

At 10:00, Sushant closes the door and slides a printed document across the table. It's 40 pages long, in a ring binder, and titled *NexaCorp Target State Architecture v3.2*. There's a coffee ring on the cover and a sticky note on page 3 that says, in someone's neat handwriting, *"Is this still true?"*. Nobody ever answered it.

On his second screen, Teams is open on a channel called `#arb-requests`. The newest message is a team lead asking, politely, whether there's any news on the database request she submitted seven weeks ago. The reply, from the ARB secretary, says she's fourth in line: "next meeting, hopefully".

"Do you know who read this?" he asks.

You shake your head.

"**Anirudh**," he says. Anirudh Bhalla is the CEO. "He told me he stopped after the first paragraph. The first paragraph is a definition of the word *architecture*." He taps the cover. "The team that wrote this was three very clever people. Two of them have left. The third asked to move into platform engineering last month. I want to know why nobody listened to them, and I want to know before you make the same mistakes."

### The archaeology of an ivory tower

You spend the rest of week 1 doing archaeology. Here is what you dig up.

**The review queue.** Every new service, database or third-party product needed approval from the Architecture Review Board (ARB). The board met once a fortnight, took four items per meeting and had a backlog of 18 requests. The median wait from submission to decision was **nine weeks**. The longest was 23 weeks, for a request to use a managed Redis cache. By the time it was approved, the team had already shipped without it.

The nine weeks isn't bad luck; it's arithmetic. Four items a fortnight is two a week. A new request joins the back of an 18-item queue, so it waits 18 ÷ 2 = **9 weeks** before the board even sees it. And the queue never shrank, because new requests arrived at roughly the rate the board cleared them. A queue that is full and stable is the worst kind: everyone waits the maximum, forever.

> **Mini-challenge:** Someone suggests the ARB should meet weekly instead of fortnightly, still taking four items. Assume (illustratively) that requests keep arriving at two a week. What happens to the wait, and what happens a month later?

<details><summary>Answer</summary>

Capacity doubles to four a week against two arriving, so the backlog drains by two a week and is gone in about 9 weeks; after that, a new request waits days, not weeks. But a month later, arrivals rise. Teams who had given up on the front door start using it again, like traffic returning to a widened road. That's good news (shadow IT shrinking), but it means more meetings is a stopgap. The lasting fix is fewer things needing a meeting at all, which is what the rest of this chapter builds.

</details>

**The document.** *Target State Architecture v3.2* describes a world of perfect domain boundaries, one event bus and one database technology. It doesn't say how to get there, who pays, or what to do this quarter. It was last updated 14 months ago.

**The shadow IT.** Because the front door took nine weeks, people used the side door. In one afternoon, you and **Ankita Bhosale**, the Head of Platform Engineering, find:

- **seven** Azure subscriptions created on personal company credit cards and later expensed;
- **three** SaaS tools bought by teams on monthly plans, one of which stores customer email addresses outside the EU;
- **30 databases** across six technologies;
- **5 front-end frameworks** in production;
- **14 microservices** in the payments area, several of which do overlapping things;
- and, most famously, **two payment services** built by two teams who didn't know about each other. One came from **Nitin Ahluwalia's** Commerce organisation, one from **Mohit Chawla's** team. Chapter 2 is about that story.

**The bill.** **Kamini Sarin**, the CFO, has already sent Sushant a chart. The Azure bill has jumped to about **£400K a month** and nobody can say which product, team or customer it's buying. That's Chapter 6, but its roots are here: when a governance function is slow, people stop asking it anything, including "should this cost £30K a month?".

**The reputation.** On Thursday you sit in on **Gayatri Khanna's** product leadership meeting. Gayatri is VP Product. When someone mentions the ARB, she says, loud enough for the room, "We don't need architecture. We need the architects to get out of the way."

Nobody laughs, because nobody thinks she's joking.

This is how teams experienced the old process. You build it from interviews with four engineering managers.

```mermaid
journey
    title A team's experience of the old architecture review
    section Week 1
      Write the 12-page request form: 2: Team
      Wait for an ARB slot: 1: Team
    section Weeks 2 to 6
      Chase the ARB secretary: 1: Team
      Ship a workaround to hit the deadline: 3: Team
    section Weeks 7 to 9
      Present to the board for 20 minutes: 2: Team, ARB
      Receive conditions nobody explains: 1: Team
    section Afterwards
      Discover the workaround is now in production: 2: Team
      Skip the ARB next time: 4: Team
```

Look at the last line. The highest "satisfaction" score in the whole journey is the moment the team decides to skip the process. The process was teaching people to avoid it.

> **Aha!** Shadow IT is rarely malice. It's a market signal: your official route is more expensive than the unofficial one. You don't fix it with a stricter policy. You fix it by making the official route cheaper.

### Friday: the brief

On Friday you go back to Sushant with your notes. He listens and then gives you the brief you'll measure yourself against all year.

"I didn't promote you to be the architecture police," he says. "I promoted you because when Saurabh's team was stuck last year, you sat with them for two days and they shipped. I want that, at the scale of the company. Here's what success looks like in a year:

1. teams ask you for help *before* they build, because it's faster than not asking;
2. we stop paying for the same thing twice;
3. when Anirudh or Kamini ask me a question about technology, I can answer it in their language;
4. Jagdish stops having nightmares."

**Jagdish Naidu** is the CISO. His nightmares involve GDPR, SOC 2, PCI DSS and, more recently, AI governance.

You walk out with a blank page and one uncomfortable question: *what is enterprise architecture actually for?*

## The framework in plain English

### EA is city planning, not designing every house

**In plain English:** enterprise architecture is the job of making many teams' separate choices add up to one estate that is affordable, safe and pointed at what the business is trying to do. You do it mostly by shaping the environment teams build in, not by making their choices for them.

**The everyday analogy:** the clearest analogy for EA is a city.

- **Building architects** design individual houses. They care about this kitchen, these stairs, this family. In software, that's a solution architect or a senior engineer designing one system.
- **City planners** don't design houses. They decide where the roads go, where the water and power run, which areas are residential or industrial, and what the building codes are. They make sure a thousand independently designed houses still form a city you can live in.

A city planner who insists on approving every kitchen layout creates a nine-week queue and a city full of illegal extensions. That's the ivory tower. A city planner who builds no roads and writes no codes gets a slum with no fire exits. That's the opposite failure, and it's where NexaCorp is heading with 30 databases and 14 payment microservices.

The good city planner does three things:

1. **Builds roads** so that the easy way to get somewhere is the right way. In EA, these are the **paved roads**: templates, platforms and golden paths.
2. **Writes a short building code** that's enforced automatically where possible. In EA, these are the **guardrails**: policies, principles and standards.
3. **Runs a planning office** that helps you with the odd, big or risky project. In EA, this is **decision support**: ADRs, RFCs, office hours and the occasional review.

The rest of this chapter is about doing those three well and resisting the urge to do anything else.

Where the analogy breaks: a city planner has the law behind them, and a house, once built, stays put for a century. You have almost no legal force, and a team can stand up a new "house" on a credit card in an afternoon. So your roads have to win on convenience, because you can't win on authority.

#### Worked example: the 23-week Redis cache, replayed

Take the managed Redis cache that waited 23 weeks. Here's the same request under the three tools, as NexaCorp plans to run them by month 3. The timings are illustrative targets, not promises.

| Step | Old ARB | New model |
|---|---|---|
| Is there a paved road? | Not asked | Not yet. Caching isn't in the template catalogue |
| Does it hit a review trigger? | Everything needed review | Possibly trigger 1, a new data store technology. The team books office hours |
| Who looks at it, and when | The full board, in week 23 | The cloud architect and you, on day 3, for 30 minutes |
| What gets decided | "Approved with conditions" | "Yes, and caching joins the approved list as a paved-road module with Platform" |
| What's written down | Minutes nobody reads | A one-page ADR, merged on day 5 |
| What checks it in production | Nobody | Azure Policy: private networking, tags, approved region |

The real win is in the second-to-last row of the new column: the *next* team that wants a cache doesn't need a meeting at all. That's how decision support turns into paved road.

> **Boundary check:** city planning makes good decisions *possible*; it doesn't make every decision good. Roads only exist for the common journeys, so novel or risky work still needs a human with judgement. And the whole model rests on a platform team with real capacity: without Ankita's engineers, a "paved road" is just a wiki page describing a road.

**Edge cases and exceptions:**

- **Buildings that predate the code.** LedgerOne is 15 years old and breaks half the principles. Treat it like a listed building: you don't demolish it, you put a stable interface in front of it and stop adding extensions (principle P8).
- **A neighbourhood arrives overnight.** An acquisition brings its own stack and its own conventions. Give it a dated transition plan, not an instant demand to comply.
- **A team that genuinely needs to leave the road.** Some PCI DSS work can't use the standard template. That's allowed. They record why in an ADR and own the extra operating cost; if three teams leave for the same reason, the road needs a new lane.

> **Mini-challenge:** Gayatri says, "If teams can build whatever they like on the paved road, what stops them building two payment services again?" Which of the three tools catches that, and why can't the other two?

<details><summary>Answer</summary>

Only decision support, backed by the capability map, catches it. A paved road makes it *easier* to build a second payment service, not harder. A guardrail checks the properties of resources (region, tags, public access), and both payment services would pass every policy. Duplication is a portfolio question: "does this capability already have an owner?". That's why P1 requires every new service to name its capability, and why P1's implications send a second application for the same capability to review.

</details>

### Four architect roles, one organisation

**In plain English:** four kinds of people design technology in a company of NexaCorp's size. They differ less in skill than in how much of the estate each one looks after, and how far ahead each one looks.

**The everyday analogy:** think of a hospital. The surgeon operating today is the staff engineer: deep skill, hands on the patient. The head of anaesthetics, who sets the standards every theatre follows, is the domain architect. The consultant who plans one patient's whole journey across departments is the solution architect. The medical director, deciding which wards to open, which scanners to buy and how the departments fit together, is the enterprise architect. Where the analogy breaks: in a hospital those roles are a ladder of rank. In architecture they're altitudes, and the person with the deepest skill is often the one lowest down.

Job titles in architecture are a mess. Two companies can use "solution architect" for completely different jobs. What matters is the **scope** of the decisions someone owns and the **time horizon** they think in.

| Role | Scope of decisions | Time horizon | Typical outputs | Success looks like | At NexaCorp |
|---|---|---|---|---|---|
| **Solution architect** | One product, programme or customer solution, end to end | Weeks to a few quarters | Solution design, integration design, non-functional requirements, ADRs for that solution | The solution ships, meets its requirements and fits the standards | One per value stream, for example the person designing the new partner-embedded insurance flow |
| **Technical / domain architect** | One technical domain across many solutions: data, security, integration, cloud, front end | Quarters to a couple of years | Reference architectures, standards, patterns, technology choices for that domain | Teams reuse the patterns and the domain stays coherent | A data architect in Tanuja Rege's team, a security architect reporting to Jagdish Naidu |
| **Enterprise architect** | The whole portfolio: capabilities, applications, data and technology against the business strategy | One to five years | Capability maps, principles, roadmaps, investment cases, the decision system itself | The organisation spends on the right things, stops duplicating and can change direction cheaply | You |
| **Staff / principal engineer** | Deep technical leadership, usually inside or across a few teams, while still writing code | Weeks to a couple of years | Critical code, technical strategy for an area, design reviews, mentoring, unblocking | Hard problems get solved and engineers around them get better | Saurabh Kohli is on this path. Some of your best "architects" will never have the title |

A few things that table hides:

- **These are altitudes, not ranks.** A great staff engineer can have more influence than a mediocre enterprise architect. The difference is what they're looking at, not how senior they are.
- **The enterprise architect does the least hands-on design.** That's uncomfortable for people who got promoted for being great designers. Your job is now to design the *system that makes decisions*, not most of the decisions themselves.
- **Staff and principal engineers are the EA's most important allies.** Will Larson describes staff archetypes such as the tech lead, the architect, the solver and the right hand. Tanya Reilly's *The Staff Engineer's Path* describes the "big picture" part of the job. Both are describing people who spread architecture *through code and conversation*, which no document can do.

```mermaid
flowchart TB
    subgraph strat["Business strategy and portfolio"]
        EA["Enterprise architect<br/>capabilities, roadmaps, principles"]
    end
    subgraph dom["Technical domains"]
        TA1["Data architect"]
        TA2["Security architect"]
        TA3["Cloud and platform architect"]
    end
    subgraph sol["Products and value streams"]
        SA1["Solution architect<br/>Get covered"]
        SA2["Solution architect<br/>Get paid"]
    end
    subgraph teams["Teams and code"]
        SE["Staff and principal engineers"]
        T["22 delivery teams"]
    end
    EA --> TA1
    EA --> TA2
    EA --> TA3
    EA --> SA1
    EA --> SA2
    TA3 --> SE
    SA1 --> T
    SA2 --> T
    SE --> T
    T -. "feedback and pain" .-> EA
```

The dotted line at the bottom matters most. In the old NexaCorp, information flowed down only. The 40-page document was a broadcast. In the new one, the teams' pain is the EA function's most important input.

#### Worked example: one request, four altitudes

The partner team wants brokers to take a customer's first premium by card inside the broker's own software. Here's who decides what.

| Altitude | The question they own | Their answer, illustratively |
|---|---|---|
| Staff-track engineer, Saurabh | How should the embedded checkout call the payment service, and what happens on a timeout? | An idempotency key on every charge, and a retry only on a known-safe status |
| Solution architect for *Get covered* | How does the whole broker journey fit together, end to end? | Quote, bind, pay and issue the policy, with one sequence diagram and its non-functional requirements |
| Security architect, under Jagdish | Does this widen PCI DSS scope? | No raw card numbers in the broker flow; use the tokenised card vault |
| Enterprise architect, you | Should this be a third payment path, or a new channel on the one we're consolidating to? | A channel on the consolidated platform; a third path would undo Chapter 2's work |

Notice that each answer is useless without the others. Saurabh's retry logic is perfect and still wrong if the payment service it calls is about to be retired.

> **Boundary check:** the table describes *scopes of decision*, not an org chart you must build. Below about 100 engineers, one person usually holds two or three altitudes. And none of these roles guarantees influence: an enterprise architect who can't explain a decision in Kamini's language has the title and none of the effect.

**Edge cases and exceptions:**

- **Vendor titles.** At cloud vendors and consultancies, "solution architect" often means a customer-facing, pre-sales role. When you hire, read the CV for the scope of decisions owned, not the title.
- **One person, two hats.** NexaCorp has no integration architect yet, so you'll cover integration as a domain yourself for a while. Say so out loud, and write down when it stops, or people will assume the EA team "owns" integration forever.
- **A staff engineer knows more than you.** When Saurabh's view and yours differ on a deep technical point, he's usually right. Your job is to check the decision fits the portfolio, not to win the argument.

> **Watch out!** Don't create all four roles because a framework said so. At 260 engineers, NexaCorp needs one enterprise architect (you), two or three domain architects who already exist under other titles, and a handful of staff engineers. Several of the "solution architect" jobs can be done by tech leads with a bit of coaching. Add headcount when a specific decision is going unmade, not before.

> **Mini-challenge:** Saurabh Kohli asks you, bluntly, "So what's the difference between you and me? I design systems too." Give him a two-sentence answer that doesn't sound like a promotion speech.

<details><summary>Answer</summary>

Something like: "You decide how the payout service should work, and you're better at that than I am. I decide whether we should have one payout service or three, who owns it, what it's allowed to depend on, and how that choice shows up in Kamini's budget." Same craft, different altitude: you optimise a system, I optimise the portfolio of systems.

</details>

### Enablement versus control

**In plain English:** you can keep an estate safe by inspecting every change, or by making the safe change the easiest one to make. The first doesn't scale past a handful of teams; the second does.

**The everyday analogy:** a motorway. The lanes, signs and junctions are the paved road. The crash barriers are guardrails: nobody approves your driving, but you can't go over the edge. And if you're moving a wind-turbine blade, you notify the highways authority in advance and get an escort: that's decision support, kept for the rare abnormal load. Where the analogy breaks: drivers can't build their own motorway when the queue is long. Teams can, and in week 1 you found seven of them.

Every EA function sits somewhere between two poles.

- **EA as control** assumes teams will make bad decisions unless stopped. It works through approval gates, mandatory reviews, standards documents and exception processes. Its unit of work is the *review*.
- **EA as enablement** assumes teams mostly want to do the right thing and will do it if it's easy. It works through platforms, templates, automated policy and advice. Its unit of work is the *paved road*.

Neither pole is wrong everywhere. A payments company can't be pure enablement: PCI DSS scope, GDPR data residency and SOC 2 controls are not suggestions. But the old NexaCorp EA team was 95% control, and the result was the worst of both worlds: slow *and* unsafe, because the dangerous work happened in the shadows.

The modern answer is to sort every concern into one of three buckets.

| Bucket | What it's for | How it's delivered | NexaCorp examples |
|---|---|---|---|
| **Paved roads** | Make the common, right thing the easiest thing | Templates, platform services, golden paths, reusable modules, starter repos | A service template with logging, identity and CI built in. A "new Azure SQL database" module that's private, encrypted and tagged by default. |
| **Guardrails** | Make the dangerous thing impossible or loud, automatically | Azure Policy, CI checks, landing zone controls, security scanning | Deny public storage accounts. Deny resources outside UK South, UK West and approved EU regions. Require `capability` and `cost-centre` tags. |
| **Decision support** | Help with the rare, big, novel or irreversible choices | ADRs, RFCs, architecture office hours, a lightweight review for a short list of triggers | Choosing a second message broker. Buying a claims platform. Splitting the payments estate. |

The rule of thumb is simple. **Push as much as you can up the table.** Every decision you can turn into a paved road stops needing a review. Every review you can turn into a guardrail stops needing a human. What's left in decision support should be genuinely hard, and it should be fast.

```mermaid
flowchart TD
    A["A team needs something new"] --> B{"Is there a paved road<br/>for this?"}
    B -->|"Yes"| C["Use the template or platform<br/>No review needed"]
    B -->|"No"| D{"Does it touch a<br/>review trigger?"}
    D -->|"No"| E["Team decides and<br/>writes a short ADR"]
    D -->|"Yes"| F["Architecture office hours<br/>within 5 working days"]
    F --> G{"Big, novel or<br/>irreversible?"}
    G -->|"No"| E
    G -->|"Yes"| H["RFC with 10-day<br/>comment window"]
    H --> I["Decision recorded<br/>as an ADR"]
    E --> J["Guardrails check<br/>at deploy time"]
    I --> J
    C --> J
    J --> K["Pain and patterns feed<br/>the next paved road"]
```

Notice where the guardrails sit: at the end, for *everybody*, regardless of which path they took. That's what lets you take the humans out of most of the middle. You don't need to review whether a team made its storage account private if Azure Policy won't let them create a public one.

The "review triggers" are a short, published list. At NexaCorp you'll start with six:

1. a new **data store technology** not already on the approved list;
2. anything that brings **cardholder data** or **special category personal data** into a new component (PCI DSS and GDPR scope);
3. a new **third-party SaaS** that stores customer data;
4. a new **runtime platform** (for example, a second Kubernetes distribution);
5. a change that creates a **new integration with LedgerOne**, the old core system;
6. anything expected to cost more than **£10K a month** (illustrative threshold).

Everything else is the team's call, recorded in an ADR. Chapter 3 is all about ADRs and RFCs: see [Chapter 3 · Architecture decision records and RFC culture](#ea-adr-rfc).

> 🔗 **Deep dive:** The platform side of the paved road, including what goes in it and how to measure adoption, is covered in [Agentic SDLC · Ch 9 · The paved road](#agentic-enterprise/h-the-paved-road), and the golden-path team set-up in [Services · Principal interview · Q50 · platform team and golden paths](#services-interview-principal/h-q50-how-would-you-set-up-a-platform-team-and-golden-paths-for-40-engineers).

> **Ivory tower alert:** If your review triggers list grows past about ten items, you've rebuilt the old ARB with extra steps. Every trigger should have an owner who explains, in one sentence, what goes wrong without it. If nobody can, delete it.

Here is the same shift as a quadrant. The horizontal axis is how much autonomy teams have. The vertical axis is how coherent the overall estate is.

```mermaid
quadrantChart
    title EA styles by autonomy and coherence
    x-axis Low team autonomy --> High team autonomy
    y-axis Low estate coherence --> High estate coherence
    quadrant-1 Enablement EA
    quadrant-2 Control EA
    quadrant-3 Bureaucratic chaos
    quadrant-4 Wild west
    Old NexaCorp ARB: [0.2, 0.3]
    Shadow IT teams: [0.85, 0.15]
    Pure central standards: [0.15, 0.7]
    Paved roads plus guardrails: [0.75, 0.75]
    Target NexaCorp year 1: [0.7, 0.65]
```

The old ARB is in the bottom-left: low autonomy *and* low coherence. That's the place where control has failed so badly that it produces neither speed nor safety. The aim isn't to run from control to chaos. It's to move up and to the right at the same time.

> **Aha!** Autonomy and coherence aren't opposites. Paved roads create both at once, because the easy path is also the consistent path. That's the whole trick of modern EA.

#### Worked example: sorting a week of requests

In week 6, five requests land. Here's where each one goes, and roughly how long it takes. Timings are illustrative.

| Request | Where it lands | What happens | Time to an answer |
|---|---|---|---|
| A new Azure SQL database for the quote service | Paved road | The team uses the secure database module | Same day, no meeting |
| A storage account with anonymous access for partner uploads | Guardrail | Policy denies it at deploy time; the error message links to the private-upload pattern | Minutes |
| An e-signature SaaS that will hold customer names and addresses | Trigger 3 | Office hours with the security architect; a data-processing check | 5 working days |
| A second message broker for the claims team | Trigger 1 (a broker stores messages), and big | RFC with a 10-day comment window | About 3 weeks |
| A new date-handling library in one service | None | The team just decides; it's internal to their service | Zero |

Four of five never reach a meeting. Under the old ARB, all five would have joined the 18-item queue.

> **Boundary check:** guardrails can only check what's visible on a resource at deploy time: region, tags, network exposure. They can't judge whether a design is sensible or whether it duplicates another team's. Review triggers also depend on honest self-reporting, so they work only while asking is cheaper than hiding.

**Edge cases and exceptions:**

- **The ambiguous trigger.** Is a cache "a new data store technology"? Teams will ask. The trigger's owner rules within a day and rewrites the wording, so the next team doesn't need to ask.
- **Salami-slicing the cost trigger.** A team splits one £10K-plus service into three smaller ones. Measure cost by `capability` tag, not by service, so the slices add back up.
- **A guardrail blocks a legitimate case.** Grant a time-limited, recorded exemption (Azure Policy supports exemptions with an expiry date), and treat repeat exemptions as a bug in the policy.

> **Mini-challenge:** A team lead asks, "Why bother with office hours for the e-signature SaaS? Just add a policy." What can't a policy see here?

<details><summary>Answer</summary>

The SaaS doesn't live in NexaCorp's Azure estate at all, so Azure Policy never sees it. It's bought on a card and configured in the vendor's portal. Where the data is stored, who the sub-processors are and whether there's a data-processing agreement are contract and configuration questions outside the cloud control plane. That's exactly why third-party SaaS holding customer data is a review trigger, and why one of week 1's shadow tools could store emails outside the EU without tripping anything.

</details>

### TOGAF, demystified

Sooner or later someone will ask, "Are we doing TOGAF?". At NexaCorp it's Kamini, who saw it on a consultancy's proposal. Here's what you need to know, without the bureaucracy.

**In plain English:** TOGAF is a big, vendor-neutral book of methods for doing enterprise architecture. Nobody uses all of it. Good architects borrow a few habits and a shared vocabulary from it, and leave the rest on the shelf.

**The everyday analogy:** it's the 600-page operations manual a hotel chain hands every new head chef. The hygiene rules and the mise-en-place habits are gold. Cooking every recipe in it, in order, before serving a single guest, would close the restaurant. Where the analogy breaks: hygiene rules are law, and TOGAF isn't. No regulator requires it, although some procurement tenders ask for TOGAF-certified staff.

**TOGAF** is The Open Group Architecture Framework. The current version is **the TOGAF Standard, 10th Edition**, published by The Open Group in 2022. Unlike earlier versions, it's **modular**: a stable core called the **Fundamental Content**, plus a set of **Series Guides** that cover specific topics such as agile, security or digital transformation. You pick the guides that fit you.

Most people who say "TOGAF" mean three ideas from it:

1. the **ADM** (Architecture Development Method), a cycle for going from "where are we?" to "we got there";
2. the **four architecture domains**, usually remembered as **BDAT**;
3. **architecture principles** written in a specific four-part format.

Two more ideas are worth knowing by name: the **Architecture Repository** and the **Enterprise Continuum**. We'll cover all five.

#### The ADM in plain English

The ADM is a loop of phases with **Requirements Management** at the centre. Every phase can feed requirements in, and every phase reads them out. Here it is with the jargon translated.

| Phase | TOGAF name | Plain English | What it looks like at NexaCorp in an agile cloud company |
|---|---|---|---|
| Preliminary | Preliminary | "How will we do architecture here?" | The EA charter, the principles, the review triggers. One week, not one quarter. |
| A | Architecture Vision | "What are we trying to change, and why should anyone care?" | A one-page vision for a change, for example "one payments platform for premiums and merchant payments". |
| B | Business Architecture | "Which business capabilities and value streams does this touch?" | The capability map and value streams from [Chapter 2](#ea-capabilities). |
| C | Information Systems Architectures (Data and Application) | "Which applications and data are involved, and who owns them?" | Application-to-capability mapping, data ownership, the integration picture. |
| D | Technology Architecture | "What platforms and infrastructure will it run on?" | Landing zones, the paved road, the approved technology list. |
| E | Opportunities and Solutions | "What are the options, and which pieces of work deliver them?" | Build vs buy vs reuse, from [Chapter 4](#ea-build-buy). Candidate epics. |
| F | Migration Planning | "In what order, at what cost, with what risk?" | A roadmap in waves, from [Chapter 5](#ea-tech-strategy). A funding ask. |
| G | Implementation Governance | "Is what's being built actually what we agreed?" | Guardrails, fitness functions, lightweight check-ins. Not a stage gate. |
| H | Architecture Change Management | "The world changed. What do we revisit?" | Superseding ADRs, refreshing the tech radar, re-planning the roadmap. |
| Centre | Requirements Management | "Keep a living list of what we need and why." | A backlog in Azure Boards or GitHub Projects, linked to ADRs. |

```mermaid
flowchart LR
    P["Preliminary<br/>how we work"] --> A["A · Vision"]
    A --> B["B · Business"]
    B --> C["C · Data and<br/>applications"]
    C --> D["D · Technology"]
    D --> E["E · Options and<br/>solutions"]
    E --> F["F · Migration<br/>planning"]
    F --> G["G · Implementation<br/>governance"]
    G --> H["H · Change<br/>management"]
    H --> A
    RM["Requirements<br/>management"] <--> B
    RM <--> D
    RM <--> F
    RM <--> H
```

The critical thing the diagram doesn't show is **speed**. TOGAF never said each phase should take a quarter. The ADM can be run in a week for a small change and in months for a merger. Your NexaCorp version runs the full loop once a quarter for the portfolio and many times, in miniature, for individual decisions.

> **Watch out!** The most common TOGAF failure is running the ADM like a waterfall: finishing phase B before anyone is allowed to think about phase D. Modern teams iterate across phases constantly. The ADM's value is as a **checklist of questions**, not a sequence of sign-offs.

**Worked example: the ADM in one week.** In week 2 you use the loop as a checklist to fix the shadow storage account from the war stories below. Each phase gets one line, not one document.

| Phase | The question, answered |
|---|---|
| A · Vision | Partner uploads stay private, in the UK or EU, with a named owner |
| B · Business | Capability: onboard a customer. Owner: the *Get covered* value stream |
| C · Data and applications | Scanned identity documents, high-sensitivity personal data; one upload service, not two |
| D · Technology | A storage account in an application landing zone, private access only |
| E · Options | Move the account, or use the partner's own upload portal. Move wins: less data shared |
| F · Migration | Copy, switch the partner over, then delete the old copy under the agreed retention rule |
| G · Governance | The "no public storage" policy, in audit now and deny later |
| H · Change | Revisit if partner volume grows tenfold, illustratively |

Five working days, eight lines, and no phase skipped by accident.

> **Boundary check:** the ADM tells you which questions to ask, never what to answer. It also can't tell you how deep to go: for a cache, phases B and F are one word each; for the payments consolidation, each phase is weeks of work. Choosing the depth is your judgement, not the framework's.

#### BDAT: the four domains

TOGAF splits architecture into four domains. The acronym **BDAT** is easier to remember than the TOGAF wording.

**The everyday analogy:** a full house survey. How the family lives in it is business; the rooms are applications; the plumbing and wiring that carry things between rooms are data; the foundations and walls are technology. A damp patch on the wall (technology) is often a leaking pipe (data) caused by a bathroom nobody owns (business).

- **Business**: what the organisation does, how it's organised and how it creates value. Capabilities, value streams, organisation, processes.
- **Data**: what information the organisation holds, who owns it, how it flows and how it's protected.
- **Application**: which applications and services exist, what they do and how they talk to each other.
- **Technology**: the platforms, infrastructure and networks they run on.

```mermaid
mindmap
  root((BDAT at NexaCorp))
    Business
      Capabilities such as Collect premiums
      Value streams such as Get paid
      Teams and owners
    Data
      Customer and policy data
      Cardholder data in PCI scope
      Ownership and lineage in Purview
    Application
      Two payment services
      ClaimFlow for claims
      LedgerOne core system
    Technology
      Azure landing zones
      AKS and Container Apps
      30 databases
```

The domains matter because most expensive mistakes cross them. The two payment services look like an *application* problem. They're actually a *business* problem (nobody owned the "collect money" capability), which caused a *data* problem (two sources of truth for payment status), which caused a *technology* problem (two stacks to secure for PCI DSS). If you only look at one domain, you fix the symptom.

> **Boundary check:** BDAT has no box for security, cost or people, and those cut through all four layers. Don't add a fifth domain for each; ask the security, cost and ownership question in every layer instead. The split is a thinking aid, not a way to divide up teams.

**Edge cases and exceptions:**

- **SaaS spans every layer.** ClaimFlow is an application, runs on the vendor's technology and holds NexaCorp's data. You don't own its technology layer, but you still own the data domain and the exit plan.
- **AI blurs data and application.** A model trained on customer data is both. Treat it as an application with data lineage, so ownership and GDPR questions follow the training data ([Chapter 8](#ea-data-ai)).

#### Architecture principles: the one TOGAF artefact everyone should steal

A **principle** is a durable rule that guides lots of future decisions. TOGAF gives a format for writing them that's genuinely useful:

- **Name**: short and memorable.
- **Statement**: the rule, in one sentence.
- **Rationale**: why it's good for the business, in business terms.
- **Implications**: what changes because of it, including what it costs and what people must stop doing.

The **implications** are the part everyone skips and the only part that matters. "Data is an asset" is a fridge magnet. "Every dataset has a named owner in Purview within 90 days, and unowned data stores get no new consumers" is a principle.

Here's the test for a good principle: **could a reasonable team disagree with it?** "Systems should be secure" fails, because nobody argues for insecure systems. "Buy before build for anything that isn't a differentiator" passes, because plenty of engineers would rather build. A principle that can't be disagreed with can't guide a decision.

**The everyday analogy:** house rules in a shared flat. "Be considerate" settles nothing. "Whoever cooks doesn't wash up" settles the argument before it starts, and someone could reasonably have chosen the opposite rule.

**Worked example.** In month 3, Mohit's team proposes building its own notification engine. Without principles, that's a two-hour debate about Kafka. With P2, it's a ten-minute one: the capability map marks "notify customers" as commodity, so a build needs an RFC that explains why NotifyHub can't do the job. The team can still win the argument, but now they argue about the business, not about taste. [Chapter 4](#ea-build-buy) runs it to the end.

**Edge cases and exceptions:**

- **Principles collide.** P2 says buy, P4 says compliant by default, and the cheapest SaaS stores data outside the EU. Publish a tie-break order (for example, safety beats speed, and speed beats cost) so the collision becomes a rule, not a row.
- **A principle with no enforcement drifts.** If no pipeline, policy or review ever checks it, it decays into a fridge magnet within a year. Each card's implications should name at least one mechanism.

> **Mini-challenge:** Which of these passes the disagreement test? (a) "Systems must be reliable." (b) "Customer-facing services run in two regions; internal tools run in one." (c) "We value simplicity."

<details><summary>Answer</summary>

Only (b). A sensible team could argue that internal tools need two regions too, or that one region is enough for some customer services, so the rule genuinely decides something and has a cost. (a) and (c) are values nobody argues against, so they can't settle a single real decision.

</details>

NexaCorp's eight principles, as filled-in cards, are in the templates section. Here's the shape of the set.

```mermaid
mindmap
  root((NexaCorp principles))
    Customers and value
      Capabilities before code
      Buy commodity, build differentiators
    Speed
      Paved road by default
      Decisions written down
    Safety
      Secure and compliant by default
      Data has an owner
    Money
      Every resource has an owner and a cost
    Change
      Evolve, don't rewrite
```

#### The Architecture Repository and the Enterprise Continuum, briefly

The **Architecture Repository** is TOGAF's name for "where all the architecture stuff lives": principles, standards, models, reference architectures, decisions and the records of governance. In 2026, that doesn't need to be a special product. At NexaCorp it will be:

- a Git repository for principles, standards and ADRs, rendered as a website;
- an EA tool for the capability map and application inventory (see the Azure section);
- Azure Boards or GitHub Projects for the work.

The **Enterprise Continuum** is TOGAF's way of saying that architecture assets range from very **generic** (industry reference models that apply to anyone) to very **specific** (NexaCorp's own payments architecture), and you should reuse from the generic end before inventing at the specific end. In practice it means: before designing an insurance data model from scratch, check whether an industry reference model exists; before designing a landing zone, start from Microsoft's.

> **Aha!** You don't need to say "Enterprise Continuum" out loud, ever. You just need the habit it describes: **reuse, then adapt, then invent**, in that order.

> **Boundary check:** a repository is only as good as its freshest entry. Spreading it across Git, an EA tool and a work tracker is fine, but each kind of truth needs exactly one home and one owner. Two copies of the capability map will disagree within a quarter.

#### Keep, adapt or throw away

Here's the verdict for a modern, agile, cloud-first company of NexaCorp's size.

| TOGAF idea | Verdict | Why, and what to do instead |
|---|---|---|
| ADM as a checklist of questions | **Keep** | It stops you forgetting the data, the migration plan or the change process. |
| ADM as a sequential, gated waterfall | **Throw away** | Iterate across phases. Use the ADM for the portfolio quarterly, and in miniature for decisions. |
| BDAT domains | **Keep** | A shared vocabulary for "which layer is this problem really in?". |
| Architecture principles in name, statement, rationale, implications form | **Keep** | The single most reusable artefact. Eight to twelve, no more. |
| Capability-based planning | **Keep** | It's how you talk to the board. Chapter 2 is built on it. |
| Requirements Management at the centre | **Adapt** | Use your normal backlog tools. Don't build a separate requirements database. |
| Architecture Repository | **Adapt** | Git plus an EA tool plus your work tracker. Not a SharePoint graveyard. |
| Enterprise Continuum | **Adapt** | Keep the reuse habit; drop the vocabulary. |
| Architecture Board | **Adapt** | Keep a small forum for the rare, big decisions. Make it advisory, time-boxed and fast. See [Chapter 10](#ea-leading-influence). |
| Architecture Compliance reviews | **Adapt** | Replace most of them with automated guardrails and fitness functions. |
| Full content metamodel with dozens of artefact types | **Throw away** for now | Start with five entity types: capability, value stream, application, data domain, team. Grow only on demand. |
| Formal Architecture Contracts for every project | **Throw away** | An ADR and a guardrail do the same job with a tenth of the paper. |
| Exhaustive baseline and target documentation before any change | **Throw away** | Document the slice you're changing, just in time. |

> **Ivory tower alert:** The tell-tale sign of TOGAF gone wrong is when the *framework's* vocabulary appears in conversations with engineers. If a team lead has to learn the phrase "Phase C deliverable" to get a database, you've lost. TOGAF is your thinking tool. Speak to teams in theirs.

> **Boundary check:** this verdict is for an agile, cloud-first company of about 260 engineers that builds most of its own software. Change the context and the verdict moves. A government department procuring from outsourced suppliers may rightly keep formal Architecture Contracts, because the contract *is* the only lever it has over someone else's delivery team.

> **Mini-challenge:** The consultancy's proposal that Kamini saw offers "a 12-week TOGAF baseline of the full current-state estate" before any change. What do you tell her?

<details><summary>Answer</summary>

Something like: "We'd pay for 12 weeks of documentation that's out of date by the time it's finished, and nothing changes for customers meanwhile. Instead, we'll map only what each change touches, starting with payments, just in time. The capability map at L1 and L2 takes weeks, not a quarter, and it's the one baseline worth having." It's the "exhaustive baseline" row of the table, in CFO language.

</details>

### EA operating models: centralised, federated, embedded

An **operating model** answers: where do architects sit, who do they report to, and who has the final say? There are three common shapes.

**The everyday analogy:** restaurant groups. A central kitchen cooks for every branch (centralised). A franchise lets each branch cook, under a small brand team that sets the menu rules and the suppliers (federated). A collective of independent chefs shares tips over a drink once a month (embedded). Where the analogy breaks: restaurants rarely share one bill and one customer database. Your 22 teams do, which is why "independent chefs" stops working sooner in software.

| Model | How it works | Strengths | Weaknesses | Use it when |
|---|---|---|---|---|
| **Centralised** | One EA team owns architecture for the whole company. Teams come to it. | Consistency. A clear owner for standards. Easy to see the whole portfolio. | Becomes a bottleneck. Drifts away from reality. The ivory tower is the default failure. | Small organisations (under about 50 engineers), heavy regulation with few products, or a short reset after chaos. |
| **Federated** | A small central EA team owns principles, the capability map and cross-cutting decisions. Domain and solution architects sit in the business areas and own their designs. | Close to delivery yet still coherent. Scales well. | Needs strong shared practices or it fragments. Dual loyalty for federated architects. | Mid to large organisations, roughly 150 to 2,000 engineers with several business lines. |
| **Embedded** | No separate EA team. Architecture is done by staff engineers and tech leads inside teams, with a lightweight community of practice. | Fast. No hand-offs. Architects stay technical. | Nobody owns the portfolio view. Duplication creeps in. Hard to talk to the board. | Start-ups and scale-ups up to roughly 100 to 150 engineers, or a single product with one platform. |

NexaCorp, at 260 engineers in 22 teams across insurance and payments, is a classic **federated** case. The old EA team tried to be centralised at the wrong size, which is why it buckled.

```mermaid
flowchart TD
    Q1{"How many engineers?"} -->|"Under about 100"| EMB["Embedded<br/>staff engineers plus a guild"]
    Q1 -->|"About 100 to 2,000"| Q2{"Several business lines<br/>or regulated domains?"}
    Q1 -->|"Over about 2,000"| FED2["Federated with<br/>divisional EA leads"]
    Q2 -->|"No, one product"| EMB2["Embedded plus one<br/>principal architect"]
    Q2 -->|"Yes"| FED["Federated<br/>small core plus domain architects"]
    Q3{"In a crisis or<br/>post-merger reset?"} -->|"Yes"| CEN["Temporarily centralised<br/>for 2 to 3 quarters"]
    FED --> Q3
    CEN -. "then hand back" .-> FED
```

The team sizes are rules of thumb, not laws. What actually tips the decision is **how many independent decisions are being made that ought to add up**. One product with 150 engineers can stay embedded. Three regulated business lines with 150 engineers probably can't.

Your NexaCorp federated model looks like this:

- **Core EA team** (you plus two, eventually): principles, capability map, portfolio roadmap, decision system, the review triggers.
- **Domain architects**, kept in their current reporting lines: a security architect under Jagdish, a data architect under Tanuja Rege (Head of Data), a cloud architect under Ankita.
- **Solution architects or senior tech leads** per value stream: one for *Get covered*, one for *Get paid*, one for *Make a claim*.
- **Staff engineers** across the teams, who join the monthly architecture community of practice.

> **Watch out!** "Federated" can become an excuse for "nobody's in charge". Write down, in the EA charter, exactly which decisions the core team owns. At NexaCorp, it's three: the principles, the review triggers and any decision that changes which team owns a capability.

> **Boundary check:** an operating model is about decision rights, not reporting lines. Moving architects between boxes on the org chart changes nothing if nobody has written down who decides what. And no operating model compensates for a missing platform team: federated EA without paved roads is just a federation of reviewers. [Team Topologies in one page](#ea-capabilities/h-team-topologies-in-one-page) covers the team shapes that make it work.

**Edge cases and exceptions:**

- **Dual loyalty.** The security architect reports to Jagdish but serves the teams. When a team's deadline and Jagdish's priority collide, the charter says who breaks the tie; otherwise the architect does, quietly and inconsistently.
- **An acquisition arrives with its own architects.** NexaCorp made three acquisitions in four years. Give each a divisional lead inside the federation for a dated period, then fold them into the domains.

> **Mini-challenge:** NexaCorp acquires a 60-engineer lending start-up with one product and its own platform team. Which model fits *that unit* for its first year, and what's the one thing you insist on from day one?

<details><summary>Answer</summary>

Embedded: one product, about 60 engineers and a working platform team is the classic case, and imposing NexaCorp's federation would slow it for no benefit. The one non-negotiable is the guardrails: its subscriptions go under NexaCorp's management groups and policy straight away, because GDPR and the CISO's accountability don't wait for integration. Autonomy inside, guardrails around.

</details>

### Measuring EA value

Kamini Sarin asks the question in week 3, in a corridor: "What's the return on an EA team?" If you can't answer it, your function will be cut in the next downturn, and it will deserve to be.

**In plain English:** EA is worth paying for only if teams get good answers faster and the company stops wasting money. So measure those results, not how busy the architects look.

**The everyday analogy:** you judge an A&E department by how long patients wait to be seen and how many come back worse, not by how many forms the nurses filled in. A busier form-filling department is usually a worse one.

The trap is measuring **activity**: number of reviews held, documents written, diagrams drawn. Those numbers go up when EA is getting worse. Measure **outcomes** instead. Here are the six NexaCorp will track.

| Metric | What it measures | How to measure it | Baseline in week 1 | Year-1 target (illustrative) |
|---|---|---|---|---|
| **Architecture decision lead time** | How long a team waits for an architecture decision | Time from first request to an Accepted ADR, from Azure Boards or GitHub | Median 9 weeks | Median 5 working days for office hours, 3 weeks for RFCs |
| **Decision latency on the big ones** | How long the organisation takes on cross-team decisions | Age of open RFCs and of decisions stuck between VPs | Two payment services argued about for 11 months | No cross-team RFC open more than 6 weeks |
| **Duplicate spend avoided** | Money not spent building or running the same capability twice | Sum of avoided build cost and retired run cost from consolidations, agreed with Finance | Unknown | Agreed figure in the annual report, signed off by Finance |
| **Paved road adoption** | Whether teams choose the easy path | Share of new services and data stores created from templates and modules | Under 10% | Over 70% |
| **Guardrail coverage** | How much safety is automatic | Share of subscriptions under the landing zone with the policy initiative assigned | 0 of 7 shadow subscriptions | 100% |
| **Delivery flow** | Whether teams are faster overall | DORA metrics: deployment frequency and change lead time | Varies by team | Improving trend for most teams |

Three notes on this table.

**First, decision lead time is the headline.** It's the number that proves you're not the ivory tower. It also directly affects DORA's change lead time: if a team waits nine weeks for a database decision, its lead time for that change is at least nine weeks.

**Second, "duplicate spend avoided" must be agreed with Finance.** Engineers love to claim savings. CFOs love to ignore them. Make Kamini's team co-own the number, use their method, and only count it when the old thing is actually switched off.

**Third, don't over-attribute.** DORA metrics improve for many reasons. Use them as a health check, not a trophy.

> 🔗 **Deep dive:** The business case for unit economics, such as cost per order, and how to put a number on cloud waste are covered in [Services · Ch 11 · FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters). NexaCorp's own version is [Chapter 6](#ea-finops).

Here's how decision support should feel from a team's side, once it's working. The whole exchange takes five working days.

```mermaid
sequenceDiagram
    participant T as Team lead
    participant OH as Architecture office hours
    participant DA as Domain architect
    participant ADR as ADR repository
    T->>OH: Book a 30-minute slot, attach a one-page context note
    OH->>OH: Check review triggers and existing ADRs
    OH-->>T: Existing ADR covers 80 percent, here is the gap
    T->>OH: Attend office hours on day 3
    OH->>DA: Pull in the data architect for the PCI question
    DA-->>T: Use the tokenised card vault, not raw PANs
    T->>ADR: Draft ADR with options and decision
    ADR-->>OH: Pull request for review
    OH-->>ADR: Approve with one comment on day 5
    ADR-->>T: Decision Accepted and searchable
```

The architect's job in this picture is to find the existing answer, connect the right expert and keep the clock running. It's not to make the decision for the team.

> **Try this Monday:** Pull the last ten architecture requests from wherever they live (email, Teams, a SharePoint list). For each, write down the date asked and the date decided. You now have a baseline for decision lead time. It'll probably be the most persuasive slide you show all quarter.

**Worked example: the baseline.** You do exactly that. Ten old requests, sorted by weeks from asking to an answer: 3, 5, 7, 8, 9, 9, 11, 14, 19 and 23. The median is the average of the fifth and sixth values: (9 + 9) ÷ 2 = **9 weeks**. The mean is 108 ÷ 10 = 10.8 weeks, dragged up by the 23-week Redis cache. Report the median as the headline and the slowest one or two as the tail, because the tail is what teams tell stories about.

> **Boundary check:** every metric here can be gamed. Decision lead time falls beautifully if you decline everything quickly, or quietly redefine "decided". Pair it with a quality signal, such as how many ADRs are superseded within six months, and with the count of shadow subscriptions, which measures the requests that never reached you.

**Edge cases and exceptions:**

- **Invisible demand.** Requests that went round you never appear in lead time. Survivorship hides the worst of the old ARB, so count new unmanaged subscriptions and SaaS invoices too.
- **When does the clock start?** At the first Teams message, or the formal form? Pick the earliest timestamp you can find and keep it fixed, or the trend means nothing.

> **Mini-challenge:** By month 4, median decision lead time has dropped from 9 weeks to 4 days, but two new shadow subscriptions have appeared. What's the most likely explanation, and what do you check first?

<details><summary>Answer</summary>

The decisions you *do* see are fast, but some teams still don't come to you, perhaps because a trigger is unclear or a paved road is missing for what they need. Check what's running in the two subscriptions: it tells you which road to build next. Lead time measures the front door; shadow IT measures whether people use it.

</details>

### What the EA team actually spends its time on

Once you know what EA is for, the calendar follows. Here's how the core team plans to split its time in quarter 1, compared with the old team's. These are illustrative shares from your own diary planning, not a benchmark.

```mermaid
pie title Core EA team time in quarter 1, illustrative
    "Office hours and decision support" : 30
    "Paved road and guardrails with Platform" : 25
    "Capability map and portfolio view" : 20
    "Executive communication" : 10
    "Mentoring staff engineers" : 10
    "Formal reviews" : 5
```

The old team spent most of its time writing the target-state document and running reviews. The new plan puts 55% into the two things teams can feel this month: answers within days, and paved roads they can use.

## Boundaries, trade-offs and anti-patterns

### When to use a formal EA function

Not every company needs an enterprise architect. Here are the triggers that tell you it's time.

| Trigger | Typical size or stage | What it looks like | EA response |
|---|---|---|---|
| **Duplicate builds** | Around 8 to 10 teams and up | Two teams build the same service without knowing. NexaCorp's payments. | A capability map and an application inventory. Chapter 2. |
| **Technology sprawl** | Around 100 engineers and up | Many databases, frameworks or clouds with no reason for the variety | A tech radar and an approved list. Chapter 5. |
| **Regulatory scope** | Any size in payments, insurance, health or finance | PCI DSS, GDPR, SOC 2 or AI Act obligations that cut across teams | Guardrails as code and clear data ownership. Chapters 7 and 8. |
| **Cost that nobody can explain** | Cloud bill growing faster than revenue | The board asks "what are we paying for?" and nobody can answer | Tagging by capability, unit economics. Chapters 2 and 6. |
| **Executives who can't follow technology decisions** | Series B onwards, or any listed company | Engineering and the board talk past each other | Capability-based planning and executive writing. Chapters 2 and 9. |
| **Mergers, acquisitions or a platform shift** | Any size | Two estates to rationalise, or a move to cloud | A temporary, more centralised EA push with a clear end date. |

### When NOT to use it, or to use much less of it

| Situation | Why heavy EA hurts here | What to do instead |
|---|---|---|
| A start-up under about 50 engineers, still finding product-market fit | The architecture will change every quarter anyway. Governance slows learning. | A few principles, a handful of ADRs, one senior engineer who cares about the big picture. |
| A single product with one platform team that already runs a good paved road | The platform team is already doing EA's job through its product | Embedded model. Add a principal engineer, not an EA team. |
| Teams with excellent DORA metrics and low duplication | You'd be fixing something that isn't broken | Watch the metrics. Intervene only where they slip. |
| A crisis that needs a decision this week | Process makes it worse | Decide, write a short ADR afterwards, review it in a month. |
| Experiments and spikes | Reviews kill exploration | A sandbox subscription with tight budget alerts and no customer data. |

### Hard boundaries and failure modes

| Failure mode | How it starts | How you spot it | The fix |
|---|---|---|---|
| **The ivory tower** | EA writes the target state alone and expects teams to follow | Long documents, nobody reading them, shadow IT rising | Co-design with teams. Measure decision lead time. Ship paved roads. |
| **The review bottleneck** | Everything needs approval "just to be safe" | A queue measured in weeks. Gayatri's "architecture bottleneck" comments. | Short trigger list, office hours, ADRs owned by teams. |
| **Framework theatre** | TOGAF, or any framework, is applied in full | Artefacts that exist to satisfy the framework, not a decision | Keep, adapt, throw away. Every artefact must serve a decision. |
| **The architecture astronaut** | Designs get more abstract and further from code | Diagrams with no owners, costs or dates | Every architect commits code, pairs or does on-call shadowing at least monthly. |
| **The absent architect** | Over-correction: "teams decide everything" | Duplication and sprawl return, no portfolio view | Keep the three core decisions central. Keep the capability map live. |
| **Standards with no road** | A rule is written before the paved road exists | Exceptions requested for nearly every case | Build the road first, then make it the rule. |
| **Measuring activity** | Success counted in reviews held | Busy architects, slow teams | Outcome metrics only: decision lead time, duplicate spend avoided. |

> **Mini-challenge:** Name the failure mode from the symptoms. Six months in, the core EA team has three architects, office hours are always full, everyone says the architects are "really helpful", and teams are still waiting two weeks for answers about the same four questions.

<details><summary>Answer</summary>

**Standards with no road**, with a touch of **measuring activity**. Popular, busy office hours answering the same questions repeatedly mean the answers never became paved roads or guardrails. Turn the four repeat questions into a template, a module or a policy, and the queue disappears.

</details>

> **Ivory tower alert:** If you ever hear yourself say "they should have asked us first", stop and ask why asking you first wasn't the obvious, fast, pleasant thing to do. The answer is your next improvement.

### How to choose

Use this rule:

> **Automate it if you can, pave it if you can't, review it only if it's big, novel or irreversible, and measure the whole thing by how fast teams get a good answer.**

And for the operating model: **embedded below about 100 engineers, federated from about 100 to a few thousand, centralised only as a temporary reset with an end date written in the charter.**

## Templates and artefacts

### Template 1: architecture principle cards (eight, filled in)

Copy these into your principles repository, one file per principle. Each has an owner and a review date, because principles that nobody owns go stale.

```markdown
## P1 · Capabilities before code

**Statement:** Every new service, product or data store must name the business capability it supports, using the NexaCorp capability map.

**Rationale:** We built two payment services because nobody could see that "Collect payment" already had an owner. Naming the capability first makes duplication visible before money is spent, and lets us report spend in the board's language.

**Implications:**
- Service templates require a `capability` field; the pipeline fails without it.
- Azure resources need a `capability` tag, enforced by Azure Policy.
- A second application for the same L3 capability triggers a review.
- Teams must learn the capability map. EA keeps it short and current.

**Owner:** Enterprise Architecture · **Review:** every 6 months
```

```markdown
## P2 · Buy commodity, build differentiators

**Statement:** We build only what makes NexaCorp different for small businesses; we buy or adopt open source for everything else.

**Rationale:** Our engineers are our scarcest resource. Every hour on a commodity, such as notification sending or identity, is an hour not spent on pricing small-business risk or getting merchants paid faster.

**Implications:**
- A build proposal for a capability marked "commodity" on the capability map needs an RFC.
- We accept some loss of flexibility from SaaS products in exchange for speed.
- Vendor exit plans are part of every buy decision.
- See Chapter 4 for the scoring model.

**Owner:** Enterprise Architecture with Procurement · **Review:** yearly
```

```markdown
## P3 · Paved road by default

**Statement:** Teams use the Platform team's templates, modules and platforms unless they record a reason not to in an ADR.

**Rationale:** The paved road gives security, observability, compliance and cost tagging for free. Diverging costs the whole company in support, hiring and audit effort.

**Implications:**
- Platform Engineering treats the paved road as a product, with a roadmap and user research.
- Leaving the road is allowed, but the team owns the extra operational and compliance work.
- Repeated departures for the same reason are a signal to improve the road, not to punish teams.

**Owner:** Head of Platform Engineering · **Review:** every 6 months
```

```markdown
## P4 · Secure and compliant by default

**Statement:** Security and compliance controls are applied automatically by the platform and policy, not by manual checklists.

**Rationale:** We handle cardholder data under PCI DSS, personal data under GDPR and customer trust under SOC 2. Manual controls fail silently; automated controls fail loudly and early.

**Implications:**
- Azure Policy denies public storage, non-approved regions and unencrypted data stores.
- New components that touch cardholder data go through a review trigger.
- Exceptions are time-limited, recorded and visible to the CISO.

**Owner:** CISO · **Review:** every 6 months, and after any audit finding
```

```markdown
## P5 · Every dataset has an owner

**Statement:** Every data store and dataset has a named owning team and a classification, recorded in the data catalogue.

**Rationale:** We have 30 databases and cannot answer "who owns customer data?". Without owners we can't meet GDPR requests, control AI use or retire anything safely.

**Implications:**
- Data stores without an owner get no new consumers.
- Integration goes through the owner's API or published events, never direct table reads.
- Ownership is registered in Microsoft Purview within 90 days of creation.

**Owner:** Head of Data · **Review:** yearly
```

```markdown
## P6 · Every resource has an owner and a cost

**Statement:** Every cloud resource is tagged with an owning team, a capability and a cost centre, and every team can see its own spend.

**Rationale:** Our Azure bill is about £400K a month and nobody can say which capability it buys. You can't manage what you can't attribute.

**Implications:**
- Untagged resources are flagged automatically and, after a grace period, denied.
- Teams review a monthly cost view by capability.
- New services above an illustrative £10K a month estimated run cost trigger a review.

**Owner:** Enterprise Architecture with Finance · **Review:** every 6 months
```

```markdown
## P7 · Decisions are written down

**Statement:** Significant technical decisions are recorded as ADRs in the owning team's repository, searchable from one place.

**Rationale:** We keep reopening the same debates because the reasoning lives in chat threads. Written decisions make onboarding faster and let us change our minds deliberately.

**Implications:**
- One ADR per significant decision, in a light template, within a week of deciding.
- Superseded decisions are marked as such, never deleted.
- Office hours start by searching existing ADRs.

**Owner:** Enterprise Architecture · **Review:** yearly
```

```markdown
## P8 · Evolve, don't rewrite

**Statement:** We change systems incrementally behind stable interfaces rather than through big-bang rewrites.

**Rationale:** Rewrites of core systems, such as LedgerOne, carry high delivery and regulatory risk and deliver no value until the end. Incremental change delivers value and learning every quarter.

**Implications:**
- Modernisation uses the strangler fig and anti-corruption layers.
- Every modernisation plan shows value delivered in each wave.
- A full rewrite proposal requires an RFC and sign-off from the CTO.

**Owner:** CTO · **Review:** yearly
```

> 🔗 **Deep dive:** Principle P8 is implemented with the strangler fig and anti-corruption layer patterns, covered in [Design Patterns · Ch 6 · Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig) and [Design Patterns · Ch 6 · Pattern: Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer).

### Template 2: the EA charter

One page. If it doesn't fit on one page, it isn't a charter.

```markdown
# NexaCorp Enterprise Architecture charter

**Version:** 1.0 · **Sponsor:** Sushant Grover, CTO · **Owner:** Principal / Enterprise Architect · **Review:** every 6 months

## Purpose
Help NexaCorp's 22 teams make technology decisions that add up: faster, safer and cheaper,
and explainable to the board in business terms.

## What we own (decided centrally)
1. The architecture principles (currently eight).
2. The review triggers (currently six) and the decision process.
3. Any decision that changes which team owns a business capability.

## What we enable (decided by teams, supported by us)
- Paved roads, co-owned with Platform Engineering.
- Guardrails, co-owned with Security and Platform.
- Decision support: office hours twice a week, RFC facilitation, ADR templates.

## What we do NOT do
- Approve designs that don't hit a review trigger.
- Write target-state documents longer than five pages.
- Choose technologies for a team's internal implementation.

## Operating model
Federated. Core EA team of 1 growing to 3. Domain architects stay in Security, Data and Platform.
Solution leads per value stream: Get covered, Get paid, Make a claim.

## Service levels
- Office hours slot offered within 3 working days.
- Office hours decision or next step within 5 working days.
- RFC comment window 10 working days; decision within 3 weeks.

## How we measure success
Decision lead time · decision latency on cross-team issues · duplicate spend avoided (agreed with Finance)
· paved road adoption · guardrail coverage · DORA trend.

## Forums
- Architecture office hours: Tuesday and Thursday, 60 minutes, open to all.
- Architecture community of practice: monthly, staff engineers and domain architects.
- Architecture forum: fortnightly, 45 minutes, only for RFCs that need cross-VP agreement.
```

### Template 3: the 90-day EA plan

Your first 90 days, published on the wiki so everyone can hold you to it.

```markdown
# 90-day plan: Enterprise Architecture at NexaCorp

## Days 1–30 · Listen and stop the bleeding
- [ ] Interview all 22 team leads and the 7 senior leaders (30 minutes each). Ask: "What decision are you waiting for?"
- [ ] Baseline decision lead time from the last 20 requests.
- [ ] Close the old ARB queue: decide, delegate or decline all 18 requests within 3 weeks.
- [ ] Publish the six review triggers and start office hours.
- [ ] With Ankita, bring the 7 shadow subscriptions under the landing zone management groups.
- [ ] Draft the 8 principles with 3 staff engineers; share for comment.

## Days 31–60 · Make the map and the first road
- [ ] First capability map, L1 and L2, with Product and Finance (Chapter 2).
- [ ] Application inventory against the map: find every duplicate.
- [ ] Tagging policy for capability and cost centre in audit mode.
- [ ] First paved road item with Platform: secure database module.
- [ ] ADR template and repository live; first 10 ADRs written with teams.

## Days 61–90 · Show value in business language
- [ ] Present the payments duplication and options to Anirudh and Kamini on one page.
- [ ] Switch tagging policy from audit to deny for new resources.
- [ ] Publish the EA charter v1.0 and the first quarterly metrics.
- [ ] Agree the method for "duplicate spend avoided" with Finance.
- [ ] Retrospective with teams: what still feels slow?
```

```mermaid
timeline
    title NexaCorp EA first 90 days
    Days 1 to 30 : Interview 22 teams : Clear the 18-item ARB queue : Office hours start : Shadow subscriptions brought under management
    Days 31 to 60 : Capability map L1 and L2 : Application inventory : Tag policy in audit mode : First paved road module
    Days 61 to 90 : One-page payments options for CEO and CFO : Tag policy set to deny : Charter v1.0 and first metrics : Team retrospective
```

> **Try this Monday:** Before you write a single principle, send one question to every team lead: *"What architecture decision are you waiting for right now, and since when?"* The answers will tell you where to start more accurately than any framework.

## The Microsoft and Azure ecosystem

You don't need a single "EA product". You need a small set of tools that each hold one kind of truth, linked together. Here's how NexaCorp maps the ideas in this chapter to the Microsoft ecosystem and a couple of specialist tools.

| EA concept | Tool | What it holds | Notes |
|---|---|---|---|
| How to adopt cloud as an organisation | **Cloud Adoption Framework (CAF)** | Strategy, plan, ready, adopt, govern, manage guidance | Microsoft's playbook for the organisational side of cloud. Its methodology names have changed over time, so check the current docs. |
| What "good" looks like for a workload | **Azure Well-Architected Framework (WAF)** | Five pillars: reliability, security, cost optimization, operational excellence, performance efficiency | Use the assessments as a team self-check, not as an EA gate. |
| The guardrails and the paved road foundation | **Azure Landing Zones** with **management groups** | Platform and application landing zones in a management group hierarchy | Owned by Ankita's Platform team. Accelerators exist in Bicep and Terraform, with Azure Verified Modules; check the current names. |
| Automatic rules | **Azure Policy** | Policy definitions and initiatives with effects such as audit, deny, modify, deployIfNotExists and append; exemptions | The principles' implications turn into policy. Chapter 7 goes deep. |
| Security posture | **Microsoft Defender for Cloud** | Secure score, recommendations, the regulatory compliance dashboard | Gives Jagdish one view across subscriptions, including the shadow ones once they're under management. |
| Identity | **Microsoft Entra** | Who people and workloads are; groups that map to teams | Team groups in Entra become the "owner" in tags and in Azure RBAC. |
| Data ownership | **Microsoft Purview** | Data map, catalogue, classification, sensitivity labels | Principle P5 lives here. Check current product naming. Chapter 8 covers it. |
| Cost transparency | **Azure Cost Management** and the **FinOps toolkit** | Spend by tag, budgets, alerts, exports, FinOps hubs | Principle P6 lives here. Chapter 6 covers it. |
| Capability map and application inventory | **SAP LeanIX** or **Ardoq** | Capabilities, applications, owners, lifecycle, relationships | Specialist EA repository tools. Both model capabilities and applications; features and integrations change, so check the vendors' current docs. A spreadsheet is fine to start. |
| Decisions and their history | **GitHub** (repos, pull requests, Discussions, Projects) or **Azure Boards** | ADRs as Markdown in repos, RFC discussions, the decision backlog | Use whichever your teams already live in. NexaCorp uses GitHub for code and ADRs and Azure Boards for portfolio planning. |

Here's how the pieces fit for one principle, P6 *Every resource has an owner and a cost*, from intention to evidence.

```mermaid
flowchart LR
    subgraph intent["Intent"]
        PR["Principle P6<br/>in the Git repo"]
        LX["Capability map<br/>in the EA tool"]
    end
    subgraph enforce["Enforcement"]
        LZ["Management groups<br/>landing zones"]
        POL["Azure Policy"]
        ENT["Microsoft Entra"]
    end
    subgraph evidence["Evidence"]
        CM["Cost Management"]
        DFC["Defender for Cloud"]
        BRD["Azure Boards"]
    end
    PR --> POL
    LX --> POL
    LZ --> POL
    ENT --> POL
    POL --> CM
    POL --> DFC
    CM --> BRD
    DFC --> BRD
```

The left side is what you *want*. The middle is what makes it *true* without anyone remembering. The right side is how you *prove* it to Kamini and Jagdish and how the leftovers become work items.

**A first guardrail, in practice.** Before any of the fancy work, NexaCorp assigns a small initiative at the top-level management group, in **audit** mode first so nothing breaks:

| Rule | Policy approach | Starting effect | Later effect |
|---|---|---|---|
| Resources must be in approved regions | Built-in allowed-locations definition | Audit | Deny |
| Storage accounts must not allow public access | Built-in storage public-access definition | Audit | Deny |
| Resource groups must carry `owner-team`, `capability` and `cost-centre` tags | Built-in require-a-tag definitions | Audit | Deny for new resource groups |
| Resources inherit tags from their resource group | Built-in inherit-a-tag definitions | Modify | Modify |
| Diagnostic settings go to the central Log Analytics workspace | DeployIfNotExists definitions | DeployIfNotExists | DeployIfNotExists |

Exact built-in definition names change, so look them up in the Azure Policy built-in list rather than copying names from a blog. The order matters more than the names: **audit, communicate, fix, then deny**.

> **Boundary check:** a deny effect blocks create and update requests; it doesn't touch what already exists. Existing resources just show as non-compliant until someone fixes them, and modify effects reach existing resources only through a remediation task. Policy also reaches only subscriptions inside your management-group hierarchy, which is why the shadow subscriptions come in first.

> **Mini-challenge:** Ankita switches "storage accounts must not allow public access" to deny. Is the shadow account from the war story below now safe?

<details><summary>Answer</summary>

No, for two reasons. If its subscription isn't under the management groups yet, the policy never sees it. Even once it is, deny only stops new or changed resources; the existing account stays public, flagged non-compliant, until someone remediates it. Audit first shows you exactly which accounts those are.

</details>

> 🔗 **Deep dive:** How to govern many team subscriptions with management groups and policy without slowing anyone down is covered in [Services · Principal interview · Q54 · thirty teams want their own subscriptions](#services-interview-principal/h-q54-thirty-teams-each-want-their-own-azure-subscriptions-how-do-you-govern-that-without-slowing-them-down), and the policy guardrails for services in [Services · Ch 10 · Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance).

**Where the Well-Architected Framework fits.** WAF is a gift to an enablement-minded EA team, because it's a *self-service* quality bar. Instead of reviewing a team's design, you ask them to run the relevant Well-Architected assessment and bring the two worst findings to office hours. They learn more, and you spend 30 minutes instead of three hours.

> 🔗 **Deep dive:** A worked Well-Architected review for a production system is in [Services · Ch 11 · The Well-Architected review](#services-scale/h-11-the-well-architected-review).

**Decision tracking in GitHub and Azure Boards.** A simple, effective set-up:

- ADRs live as Markdown files in each team's repository under `docs/adr/`, plus a central `architecture` repository for cross-cutting ones.
- RFCs are pull requests to the central repository, with discussion in the pull request or in GitHub Discussions.
- A GitHub Project (or an Azure Boards query) tracks open RFCs and their age, which is your **decision latency** metric.
- Office hours requests are issues with a template, so decision lead time is measured automatically from issue creation to ADR merge.

> **Watch out!** Don't buy an EA repository tool in week 1. The tool will happily hold a capability map nobody agrees with. Agree the map on a whiteboard and in a spreadsheet first, prove it's useful in one executive conversation, *then* move it into LeanIX, Ardoq or whatever fits.

## War stories

> **War story: the 40-page document that cost a year.** NexaCorp's *Target State Architecture v3.2* specified one event bus for the whole company. It was right, technically. But it said nothing about who would build it or when, so teams waiting for "the bus" each built a temporary queue. Fourteen months later there were four messaging technologies in production. The document had been ignored, but its existence still did damage: it let leaders believe the problem was handled. **Lesson:** a target state without a funded first step is worse than no target state, because it creates a false sense of progress. Always ship the first slice of the road with the map.

> 🔗 **Deep dive:** When NexaCorp finally picks a broker, the technical comparison lives in [Messaging · Ch 7 · Choosing a broker — The five questions, in order](#messaging-choosing/h-the-five-questions-in-order). The EA decision is about *how many* brokers and *who owns the platform*; the messaging track covers *which one*.

> **War story: the review queue that created the risk it existed to prevent.** One of the shadow subscriptions you found in week 1 was created by a team waiting seven weeks for an ARB slot to use Azure Blob Storage for document uploads. They needed it for a partner launch, so they created a pay-as-you-go subscription and a storage account with anonymous access "temporarily". It held scanned identity documents from small-business owners for four months. Nobody was malicious. The control process simply made the unsafe route faster than the safe one. **Lesson:** measure your governance by the risk it actually removes, not the risk it claims to manage. A policy that denies public storage everywhere would have prevented this in milliseconds.

> **War story: the architect who said yes too fast.** In month 2, eager to prove you're not the ivory tower, you approve in office hours a team's request to adopt a new document database "for this one service". Three weeks later, two more teams cite your approval as precedent. You've accidentally set a standard. **Lesson:** enablement isn't the same as saying yes. Decisions that look local but set a precedent, such as a new data store technology, are exactly why review triggers exist. The fix was simple and humbling: an ADR that explained the decision was scoped to one service, and an entry on the tech radar ([Chapter 5](#ea-tech-strategy)) marking the technology as *Assess*, not *Adopt*.

## Interview corner

**Q1. What's the difference between a solution architect, an enterprise architect and a staff engineer?**

It's altitude and time horizon. A solution architect makes one product or programme work end to end, over weeks to quarters. An enterprise architect looks at the whole portfolio of capabilities, applications, data and technology against the business strategy, over one to five years, and designs the system that makes decisions. A staff or principal engineer leads deep technical work while still close to code. At NexaCorp I'd say: the staff engineer decides how the payout service works; the enterprise architect decides whether we need one payout service or three and who owns it. More in the [Tier 1 interview bank](#ea-interview-tier1).

**Q2. Is TOGAF still relevant?**

Parts of it. I keep the ADM as a checklist of questions, the BDAT domains as shared vocabulary, architecture principles in the name, statement, rationale and implications form, and capability-based planning. I adapt the architecture board into a fast, advisory forum and replace most compliance reviews with automated guardrails. I throw away the waterfall reading of the ADM, exhaustive baseline documentation and per-project architecture contracts. The TOGAF Standard, 10th Edition is modular precisely so you can pick what fits.

**Q3. How would you turn around an EA function that teams see as an ivory tower?**

First, listen: ask every team what decision they're waiting for and baseline decision lead time. Second, clear the queue fast: decide, delegate or decline everything outstanding. Third, shrink what needs review to a short list of triggers, and give everything else to teams with an ADR. Fourth, build one paved road and one guardrail with the platform team so teams feel a benefit within a month. Finally, measure outcomes, especially decision lead time and duplicate spend avoided, and publish them. See [Tier 3](#ea-interview-tier3) for the executive-scenario version.

**Q4. How do you measure the value of enterprise architecture?**

With outcomes, not activity. My headline metric is architecture decision lead time: how long a team waits for a good answer. Then decision latency on cross-team issues, duplicate spend avoided (with the method agreed with Finance and counted only when something is switched off), paved road adoption, guardrail coverage and the DORA trend as a health check. Reviews held and documents written are anti-metrics.

**Q5. Centralised, federated or embedded EA: which would you choose?**

It depends on scale and how many independent decisions need to add up. Embedded below about 100 engineers; federated for roughly 100 to a few thousand engineers with several business lines or regulated domains; centralised only as a time-boxed reset after chaos or a merger. For a 260-engineer insurance and payments company, federated: a small core owning principles, review triggers and capability ownership, with domain architects staying in Security, Data and Platform.

## Check your understanding

1. **What are EA's three tools, in the order you should reach for them?**

<details><summary>Answer</summary>

Guardrails and paved roads first (automate it if you can, pave it if you can't), and decision support only for big, novel or irreversible choices.

</details>

2. **The ARB clears four items a fortnight and has 18 waiting. How long does a new request wait?**

<details><summary>Answer</summary>

About 9 weeks: 18 items at two a week.

</details>

3. **What happens if you write "Data is an asset" as a principle?**

<details><summary>Answer</summary>

Nothing. Nobody can disagree with it, so it can't settle a decision. Rewrite it with implications, as P5 does.

</details>

4. **Which would you choose for a 90-engineer, single-product company: centralised, federated or embedded?**

<details><summary>Answer</summary>

Embedded, with one principal engineer looking at the big picture.

</details>

5. **Why report the median decision lead time rather than the mean?**

<details><summary>Answer</summary>

One 23-week outlier drags the mean up. The median shows the typical wait; report the tail separately.

</details>

6. **A policy set to deny is assigned today. What happens to non-compliant resources created last year?**

<details><summary>Answer</summary>

They keep running, flagged non-compliant, until someone remediates them.

</details>

## Key takeaways

- **EA is city planning.** Build roads, write a short building code and run a helpful planning office. Don't design every house.
- **The four architect roles differ by altitude**, not rank. Staff and principal engineers are EA's best allies.
- **Enablement beats control** for most decisions: paved roads first, guardrails second, decision support only for big, novel or irreversible choices.
- **Shadow IT is a price signal.** Make the official route cheaper than the unofficial one.
- **TOGAF is a toolbox.** Keep the ADM as a checklist, BDAT, principles and capability-based planning. Throw away the waterfall and the paperwork.
- **A principle that can't be disagreed with can't guide a decision.** The implications are the part that matters.
- **Choose the operating model by scale.** Federated fits NexaCorp's 260 engineers and 22 teams.
- **Measure outcomes.** Decision lead time is the number that proves you're not the ivory tower.

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022): Fundamental Content and Series Guides, including the ADM, architecture principles and the Architecture Repository.
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019).
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022).
- Will Larson, *Staff Engineer: Leadership Beyond the Management Track* (2021) and staffeng.com.
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018).
- DORA research and reports, dora.dev.
- Michael Nygard, "Documenting Architecture Decisions" (2011), and adr.github.io.
- Thoughtworks Technology Radar, thoughtworks.com/radar.
- Microsoft Learn: Cloud Adoption Framework for Azure; Azure Well-Architected Framework; Azure Landing Zones; Azure Policy documentation and built-in definitions; Microsoft Defender for Cloud regulatory compliance; Microsoft Purview; Azure Cost Management and the FinOps toolkit.
- SAP LeanIX and Ardoq product documentation (check current features).
