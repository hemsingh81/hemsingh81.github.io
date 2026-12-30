---
title: Chapter 1 · What enterprise architecture actually is
track: Enterprise Architecture
date: 2026-12-02
summary: What an enterprise architect really does, compared with solution and technical architects and staff engineers. Why modern EA helps teams instead of controlling them. TOGAF in plain English, with what to keep, change or drop. NexaCorp's eight architecture principles, the three EA operating models and how to prove that EA is worth its cost.
---

On page 3 of a thick document there is a sticky note with one small question: "Is this still true?" Nobody ever answered it. After this page, you can say what an enterprise architect is for, and what is not their job. You can also choose the few habits that make 22 teams faster, and leave the rest in the book.

## Learning objectives

After reading this page, you'll be able to:

- Explain what enterprise architecture is and what it isn't.
- Compare the four architect roles.
- Choose between helping teams and controlling them.
- Decide which parts of TOGAF to keep.
- Measure whether an architecture team adds value.

## In short

**Enterprise architecture (EA)** is the work of helping a whole organisation make technology decisions that fit together. A solution architect makes one system work. An enterprise architect makes the systems of 22 teams work *together*. They must be cheap and safe enough to run, and serve the business strategy.

Bad EA is an ivory tower (architects far from real work). It looks like this:

- a 40-page document that nobody reads;
- a review board with a nine-week queue;
- engineers who quietly go around it.

Good EA is mostly invisible. You see it as:

- **paved roads** (ready-made standard ways) that make the right thing the easy thing;
- **guardrails** (automatic safety rules) that stop the dangerous thing;
- **decision support** (help with decisions) that turns a three-month argument into a one-page record in a week.

This chapter covers six things:

- the four architecture roles and how they differ;
- enablement versus control;
- TOGAF in plain English, with what to keep, adapt and throw away in an agile cloud company;
- NexaCorp's eight architecture principles;
- the three EA operating models and when to use each;
- how to measure whether EA is worth its salary.

It ends with three templates you can copy on Monday: principle cards, an EA charter (a short document that says what EA does) and a 90-day plan.

## Words you need

| Word | Simple meaning |
|---|---|
| Enterprise architecture (EA) | Helping the whole company's technology decisions fit together |
| Solution architect | Designs one product or solution from end to end |
| Staff engineer | A very senior engineer who still writes code |
| Ivory tower | Architects who write documents far from real work |
| Enablement | Making the right way the easy way |
| Paved road | A ready-made, supported way to build |
| Guardrail | An automatic rule that stops dangerous actions |
| ARB | Architecture Review Board, a group that reviews designs |
| ADR | Architecture decision record, a short note on one decision |
| RFC | A written proposal that asks others for comments |
| TOGAF | A large, well-known set of methods for EA |
| Capability | Something the business does, such as taking payments |
| Principle | A long-lasting rule that guides many decisions |
| Operating model | Where architects sit and who decides what |
| Lead time | The time from asking to getting the result |

## The organisational crisis

The email with your promotion has two lines. The document that comes with it has 40 pages.

### Monday, week 1: the promotion

The email from **Vikram**, the CTO (head of technology), arrived at 07:52. It had two lines.

*"Congratulations, you're NexaCorp's Principal / Enterprise Architect from today. Come and see me at 10. Bring coffee, not slides."*

NexaCorp sells insurance and payments to small businesses in the UK and EU. A café owner can insure her shop, take card payments and receive the money the next morning, all from one app. Accountants and brokers (sellers in the middle) sell the products again through a partner website.

The company has about **900 staff** and about **260 engineers** in **22 teams**. It grows so fast that nobody has had time to tidy up.

At 10:00, Vikram closes the door and pushes a printed document across the table. It has 40 pages in a ring binder. Its title is *NexaCorp Target State Architecture v3.2* (a description of the future systems).

There is a coffee ring on the cover. On page 3 a sticky note says in neat handwriting, *"Is this still true?"*. Nobody ever answered it.

On his second screen, Teams shows a channel called `#arb-requests`. In the newest message, a team lead asks politely about a database request. She sent it seven weeks ago. The ARB secretary replies that she is fourth in the queue: "next meeting, hopefully".

"Do you know who read this?" he asks.

You shake your head.

"**Rajesh**," he says. Rajesh is the CEO (head of the company). "He told me he stopped after the first paragraph. The first paragraph is a definition of the word *architecture*." He taps the cover.

"Three very clever people wrote this. Two of them have left. The third asked to move to platform engineering last month. I want to know why nobody listened to them. And I want to know before you make the same mistakes."

### The archaeology of an ivory tower

For the rest of week 1, you dig into the past. This is what you find.

**The review queue.** Every new service, database or outside product needed approval from the Architecture Review Board (ARB).

- The board met every two weeks and handled four items each time.
- 18 requests were waiting.
- The median (middle) wait from request to decision was **nine weeks**.
- The longest was 23 weeks, for a request to use a managed Redis cache. When it was approved, the team had already released without it.

The nine weeks is not bad luck. It is simple maths.

- Four items every two weeks is two per week.
- A new request joins the back of a queue of 18 items.
- So it waits 18 ÷ 2 = **9 weeks** before the board even sees it.

The queue never got shorter. New requests arrived about as fast as the board finished them. A queue that is always full is the worst kind: everyone waits the longest time, for ever.

> **Mini-challenge:** Someone suggests that the ARB meets every week, not every two weeks, and still takes four items. Assume (illustratively) that two requests still arrive each week. What happens to the wait, and what happens a month later?

<details><summary>Answer</summary>

The board can now handle four a week, and two arrive. So the queue gets shorter by two each week. It is empty in about 9 weeks. After that, a new request waits days, not weeks.

But a month later, more requests arrive. Teams that had stopped asking start to ask again, like more cars on a wider road. That is good news, because shadow IT gets smaller.

But it means extra meetings only help for a while. The lasting fix is that fewer things need a meeting at all. The rest of this chapter builds that.

</details>

**The document.** *Target State Architecture v3.2* describes a perfect world: clear domain boundaries, one event bus (message system) and one database technology. It does not say how to get there, who pays, or what to do this quarter. It was last updated 14 months ago.

**The shadow IT** (technology used without approval). The official way took nine weeks, so people used a side way. In one afternoon, you and **Ritu**, the Head of Platform Engineering, find:

- **seven** Azure subscriptions (cloud accounts) paid with personal company credit cards and claimed back later;
- **three** SaaS (online software) tools that teams bought on monthly plans; one of them stores customer email addresses outside the EU;
- **30 databases** across eight engines;
- **5 front-end frameworks** in production (the live system);
- **14 microservices** (small services) in the payments area, several of which do the same things;
- and the best-known case: **two payment services** built by two teams who did not know about each other. One came from **Sandeep's** Commerce organisation and one from **Amit's** team. Chapter 2 is about that story.

**The bill.** **Seema**, the CFO (head of finance), has already sent Vikram a chart. The Azure bill has jumped to about **£400K a month**. Nobody can say which product, team or customer it pays for.

That is Chapter 6, but it starts here. When the rules process is slow, people stop asking it anything, even "should this cost £30K a month?".

**The reputation.** On Thursday you join a product leadership meeting led by **Divya**, the VP Product. Someone mentions the ARB. She says, loud enough for the whole room, "We don't need architecture. We need the architects to get out of the way."

Nobody laughs, because everyone knows she means it.

This is how teams experienced the old process. You build the picture from interviews with four engineering managers.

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

Look at the last line. The highest "satisfaction" score in the whole journey is when the team decides to skip the process. The process was teaching people to avoid it.

> **Aha!** Shadow IT is rarely done with bad intent. It is a signal: your official way costs more than the unofficial way. A stricter rule does not fix it. Making the official way cheaper does.

### Friday: the brief

On Friday you take your notes back to Vikram. He listens. Then he tells you the goals you will measure yourself against all year.

"I didn't promote you to be the architecture police," he says. "Last year Arjun's team was stuck. You sat with them for two days and they delivered. That is why I promoted you. I want that for the whole company. In one year, success looks like this:

1. teams ask you for help *before* they build, because it's faster than not asking;
2. we stop paying for the same thing twice;
3. when Rajesh or Seema ask me a question about technology, I can answer it in their language;
4. Sanjay stops having nightmares."

**Sanjay** is the CISO (head of security). He worries about GDPR, SOC 2, PCI DSS (laws and security standards) and, more recently, AI rules.

You leave with a blank page and one hard question: *what is enterprise architecture really for?*

## The framework in plain English

What is enterprise architecture really for? The answer starts with a city, not with a computer.

### EA is city planning, not designing every house

**In plain English:** enterprise architecture is the job of making many teams' separate choices add up to one technology estate (all the systems). The estate must be affordable, safe and serve the business goals. You mostly do this by shaping the environment that teams build in. You do not make their choices for them.

**The everyday analogy:** a city is the clearest comparison for EA.

- **Building architects** design single houses. They care about this kitchen, these stairs, this family. In software, that is a solution architect or a senior engineer designing one system.
- **City planners** do not design houses. They decide where roads go and where water and power run. They decide which areas are for homes or factories, and write building rules. They make sure that a thousand separately designed houses still make a city you can live in.

A city planner who must approve every kitchen creates a nine-week queue and a city full of illegal extensions. That is the ivory tower. A city planner who builds no roads and writes no rules gets a slum with no fire exits.

That is the opposite failure. NexaCorp is heading there with 30 databases and 14 payment microservices.

A good city planner does three things:

1. **Builds roads**, so the easy way to get somewhere is also the right way. In EA these are **paved roads**: templates, platforms and golden paths (recommended ways).
2. **Writes a short building code** that is enforced automatically where possible. In EA these are **guardrails**: policies, principles and standards.
3. **Runs a planning office** that helps with unusual, big or risky projects. In EA this is **decision support**: ADRs, RFCs, office hours (open time for questions) and sometimes a review.

The rest of this chapter is about doing these three well, and not doing anything else.

But a city planner has the law on their side, and a house stays for a hundred years. You have almost no legal power.

A team can create a new "house" with a credit card in one afternoon. So your roads must win because they are easier. You cannot win by authority. For example, a team takes Ritu's database module because the database is there the same day. No team takes it because a document says so.

#### Worked example: the 23-week Redis cache, replayed

Take the Redis cache request that waited 23 weeks. Here it is again with the three tools, as NexaCorp plans to run them by month 3. The times are illustrative targets, not promises.

| Step | Old ARB | New model |
|---|---|---|
| Is there a paved road? | Not asked | Not yet. Caching is not in the list of templates |
| Does it need a review? | Everything needed review | Possibly trigger 1 (a new type of data store). The team books office hours |
| Who looks at it, and when | The full board, in week 23 | The cloud architect and you, on day 3, for 30 minutes |
| What is decided | "Approved with conditions" | "Yes, and caching joins the approved list as a paved-road module with the Platform team" |
| What is written down | Meeting notes nobody reads | A one-page ADR, added to the repo on day 5 |
| What checks it in production | Nobody | Azure Policy: private networking, tags, approved region |

The real win is in the new column: caching becomes a paved-road module. The *next* team that wants a cache needs no meeting at all. That is how decision support becomes a paved road.

> **Boundary check:** city planning makes good decisions *possible*. It does not make every decision good. Roads only exist for common journeys, so new or risky work still needs a person with good judgement. The whole model also needs a platform team with real time and people. Without Ritu's engineers, a "paved road" is only a wiki page that describes a road.

**Edge cases and exceptions:**

- **Buildings older than the rules.** LedgerOne is 15 years old and breaks half the principles. Treat it like a protected old building. Do not knock it down. Put a stable interface (fixed entry point) in front of it and stop adding to it (principle P8).
- **A new area arrives at once.** A bought company brings its own technology and habits. Give it a change plan with dates. Do not demand that it follows your rules at once.
- **A team that really needs to leave the road.** Some PCI DSS work (card data security) cannot use the standard template. That is allowed. The team records why in an ADR and pays the extra running cost. If three teams leave for the same reason, the road needs a new option.

> **Mini-challenge:** Divya has a question. "If teams can build what they like on the paved road, what stops them building two payment services again?" Which of the three tools catches that, and why can't the other two?

<details><summary>Answer</summary>

Only decision support catches it, with help from the capability map.

- A paved road makes it *easier* to build a second payment service, not harder.
- A guardrail checks settings of cloud resources (region, tags, public access). Both payment services would pass every policy.
- Duplication is a question about all projects together: "does this capability already have an owner?".

That is why principle P1 says every new service must name its capability. It also says that a second application for the same capability goes to review.

</details>

### Four architect roles, one organisation

**In plain English:** four kinds of people design technology in a company of NexaCorp's size. Their skills differ less than you think. The main difference is how much each one looks after, and how far ahead they look.

**The everyday analogy:** think of a hospital.

- The surgeon operating today is like the staff engineer: deep skill, hands on the patient.
- The head of anaesthetics, who sets the standards for every operating room, is like the domain architect.
- The senior doctor who plans one patient's whole treatment across departments is like the solution architect.
- The medical director, who decides which wards to open, which scanners to buy and how departments fit, is like the enterprise architect.

In a hospital, though, these roles are ranks, one above another. In architecture they are different heights of view. The person with the deepest skill is often at the lowest height.

Job titles in architecture are confusing. Two companies can use "solution architect" for very different jobs. What matters is the **scope** (how wide) of decisions a person owns, and the **time horizon** (how far ahead) they think. For example, "should we try the payout again after a timeout?" is a question for this week, and for one team. "Do we still want LedgerOne in five years?" is yours.

| Role | Scope of decisions | Time horizon | Typical outputs | Success looks like | At NexaCorp |
|---|---|---|---|---|---|
| **Solution architect** | One product, programme or customer solution, from start to end | Weeks to a few quarters | Solution design, integration (connecting) design, non-functional requirements (speed, safety and so on), ADRs for that solution | The solution is delivered, meets its needs and follows the standards | One for each value stream (flow of value to customers), for example the person designing the new flow for partner-sold insurance |
| **Technical / domain architect** | One technical area across many solutions: data, security, integration, cloud, front end | Quarters to a couple of years | Reference architectures (model designs), standards, patterns, technology choices for that area | Teams use the patterns again, and the area stays consistent | A data architect in Nisha's team, a security architect who reports to Sanjay |
| **Enterprise architect** | Everything together: capabilities, applications, data and technology, compared with the business strategy | One to five years | Capability maps, principles, roadmaps, investment cases, the way decisions are made | The company spends on the right things, stops building things twice and can change direction cheaply | You |
| **Staff / principal engineer** | Deep technical leadership, usually inside or across a few teams, while still writing code | Weeks to a couple of years | Important code, technical strategy for an area, design reviews, coaching, removing blocks | Hard problems get solved and the engineers around them improve | Arjun is moving towards this. Some of your best "architects" will never have the title |

The table hides a few things:

- **These are heights of view, not ranks.** A great staff engineer can have more influence than an average enterprise architect. The difference is what they look at, not how senior they are.
- **The enterprise architect does the least hands-on design.** This feels uncomfortable if you were promoted for being a great designer. Your job now is to design the *system that makes decisions*, not most of the decisions.
- **Staff and principal engineers are the EA's most important helpers.** Will Larson describes types of staff role, such as the tech lead, the architect, the solver and the right hand. Tanya Reilly's book *The Staff Engineer's Path* describes the "big picture" part of the job. Both describe people who spread architecture *through code and conversation*. No document can do that.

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

The dotted line at the bottom matters most. In the old NexaCorp, information only went down. The 40-page document spoke and did not listen. In the new one, the teams' problems are the most important input to EA.

#### Worked example: one request, four altitudes

The partner team wants brokers to take a customer's first premium (insurance payment) by card inside the broker's own software. This is who decides what.

| Altitude | The question they own | Their answer, illustratively |
|---|---|---|
| Staff-track engineer, Arjun | How should the embedded checkout call the payment service, and what happens if there is no answer in time? | An idempotency key (a code that stops double charging) on every charge, and a retry only when the status shows it is safe |
| Solution architect for *Get covered* | How does the whole broker journey fit together, from start to end? | Quote, bind (start the cover), pay and issue the policy, with one sequence diagram and its non-functional requirements |
| Security architect, under Sanjay | Does this make more systems follow card security rules (PCI DSS scope)? | No raw card numbers in the broker flow; use the tokenised card vault (safe store that gives back codes) |
| Enterprise architect, you | Should this be a third payment path, or a new channel on the one we are combining into? | A channel on the combined platform; a third path would undo the work of Chapter 2 |

Each answer is useless without the others. Arjun's retry logic can be perfect and still wrong, if the payment service it calls will soon be removed.

> **Boundary check:** the table shows *kinds of decision*, not an organisation chart you must build. Below about 100 engineers, one person usually holds two or three of these roles. No role gives you influence automatically. An enterprise architect who cannot explain a decision in Seema's language has the title but no effect.

**Edge cases and exceptions:**

- **Seller titles.** At cloud companies and consulting firms, "solution architect" often means a sales role that talks to customers. When you hire, read the CV for the decisions the person owned, not the title.
- **One person, two roles.** NexaCorp has no integration architect yet, so you will cover integration yourself for a while. Say this clearly. Write down when it ends, or people will think the EA team "owns" integration for ever.
- **A staff engineer knows more than you.** When you and Arjun disagree on a deep technical point, he is usually right. Your job is to check the decision fits the whole company, not to win the argument.

> **Watch out!** Do not create all four roles just because a method says so. At 260 engineers, NexaCorp needs one enterprise architect (you), two or three domain architects who already exist under other titles, and a few staff engineers. Tech leads with a little coaching can do several "solution architect" jobs. Hire more people only when a real decision is not being made.

> **Mini-challenge:** Arjun asks you directly, "So what's the difference between you and me? I design systems too." Answer in two sentences without sounding proud of your new title.

<details><summary>Answer</summary>

Something like: "You decide how the payout service should work, and you are better at that than I am. I decide whether we should have one payout service or three, who owns it, what it may depend on, and how that shows in Seema's budget."

It is the same skill at a different height. You improve a system. I improve the whole set of systems.

</details>

### Enablement versus control

**In plain English:** you can keep systems safe in two ways. You can check every change. Or you can make the safe change the easiest one. The first way stops working after a few teams. The second keeps working.

**The everyday analogy:** a motorway.

- The lanes, signs and junctions are the paved road.
- The safety barriers are guardrails. Nobody approves your driving, but you cannot go over the edge.
- If you move a huge wind-turbine blade, you tell the road authority first and get an escort. That is decision support, used only for rare unusual loads.

Only one thing is different: drivers cannot build their own motorway when the queue is long. Teams can. In week 1 you found seven of those.

Every EA team sits somewhere between two ends.

- **EA as control** thinks teams will make bad decisions unless someone stops them. It uses approval gates, required reviews, standards documents and exception steps. Its main unit of work is the *review*.
- **EA as enablement** thinks teams mostly want to do the right thing, and will do it if it is easy. It uses platforms, templates, automatic rules and advice. Its main unit of work is the *paved road*.

"So from now on you only help, and you never say no?" Sanjay asks. "Then I'll sleep even worse."

"Some things stay forbidden," you say. "PCI DSS scope, GDPR data location and SOC 2 controls are required, not optional. But a machine says that no, within minutes. Not a meeting, after nine weeks."

"And the machine says it to everybody?"

"To everybody. To me too."

So neither end is always wrong. But the old NexaCorp EA team was 95% control. The result was the worst of both: slow *and* unsafe, because the dangerous work happened in secret.

The modern answer is to put every concern into one of three groups.

| Bucket | What it's for | How it's delivered | NexaCorp examples |
|---|---|---|---|
| **Paved roads** | Make the common, correct thing the easiest thing | Templates, platform services, golden paths, reusable modules, starter repos | A service template with logging, identity and CI (automatic build and test) built in. A "new Azure SQL database" module that is private, encrypted and tagged by default. |
| **Guardrails** | Make the dangerous thing impossible or very visible, automatically | Azure Policy, CI checks, landing zone (ready-made Azure setup) controls, security scanning | Block public storage accounts. Block resources outside UK South, UK West and approved EU regions. Require `capability` and `cost-centre` tags. |
| **Decision support** | Help with rare, big, new or hard-to-undo choices | ADRs, RFCs, architecture office hours, a small review for a short list of triggers | Choosing a second message broker. Buying a claims platform. Splitting the payment systems. |

The simple rule is: **move as much as you can up the table.** Each decision that becomes a paved road no longer needs a review. For example, ten teams will ask for a private database this year. Build the module after the first one, and nine of those talks never happen. Each review that becomes a guardrail no longer needs a person. What is left in decision support should be really hard, and it should be fast.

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

Look where the guardrails are: at the end, for *everybody*, on every path. That is why people can be removed from most of the middle. You do not need to check if a team made its storage account private when Azure Policy does not let them create a public one.

The "review triggers" (things that require a review) are a short, published list. At NexaCorp you start with six:

1. a new **data store technology** that is not on the approved list;
2. anything that brings **cardholder data** or **special category personal data** into a new component (PCI DSS and GDPR scope). Cardholder data means card numbers and related data. Special category means sensitive data such as health;
3. a new **outside SaaS** that stores customer data;
4. a new **runtime platform** (system that runs code; for example, a second Kubernetes distribution);
5. a change that creates a **new connection to LedgerOne**, the old main system;
6. anything expected to cost more than **£10K a month** (illustrative limit).

Everything else is the team's decision, recorded in an ADR. Chapter 3 is about ADRs and RFCs: see [Chapter 3 · Architecture decision records and RFC culture](#ea-adr-rfc).

> 🔗 **Deep dive:** This is the platform side of the paved road: what goes in it and how to measure its use. See [Agentic SDLC · Ch 9 · The paved road](#agentic-enterprise/h-the-paved-road). For the set-up of a golden-path team, see [Services · Principal interview · Q50 · platform team and golden paths](#services-interview-principal/h-q50-how-would-you-set-up-a-platform-team-and-golden-paths-for-40-engineers).

> **Ivory tower alert:** If your list of review triggers grows past about ten items, you have rebuilt the old ARB with extra steps. Every trigger needs an owner who can say in one sentence what goes wrong without it. If nobody can, delete it.

This is the same change shown as a four-box chart. The horizontal axis is how much freedom teams have. The vertical axis is how consistent the whole set of systems is.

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

The old ARB is in the bottom-left: little freedom *and* little consistency. There, control has failed so badly that you get neither speed nor safety. The aim is not to move from control to disorder. It is to move up and to the right at the same time.

> **Aha!** Freedom and consistency are not opposites. Paved roads create both, because the easy way is also the consistent way. That is the main idea of modern EA.

#### Worked example: sorting a week of requests

In week 6, five requests arrive. Read only the first column, and guess: which of them need a meeting? The times are illustrative.

| Request | Where it lands | What happens | Time to an answer |
|---|---|---|---|
| A new Azure SQL database for the quote service | Paved road | The team uses the secure database module | Same day, no meeting |
| A storage account that anyone can read without login, for partner uploads | Guardrail | The policy blocks it at release time; the error message links to the private-upload method | Minutes |
| An online e-signature (digital signing) service that will hold customer names and addresses | Trigger 3 | Office hours with the security architect; a data-handling check | 5 working days |
| A second message broker for the claims team | Trigger 1 (a broker stores messages), and it is big | RFC with 10 days for comments | About 3 weeks |
| A new date-handling code library in one service | None | The team just decides; it only affects their service | Zero |

Four of five never reach a meeting. With the old ARB, all five would have joined the queue of 18 items.

> **Boundary check:** guardrails can only check what is visible on a resource at release time: region, tags, network access. They cannot judge if a design is sensible or repeats another team's work. Review triggers also depend on honest reporting. They work only while asking is cheaper than hiding.

**Edge cases and exceptions:**

- **The unclear trigger.** Is a cache "a new data store technology"? Teams will ask. The owner of the trigger decides within a day and improves the wording, so the next team does not need to ask.
- **Cutting the cost into slices.** A team splits one service of more than £10K into three smaller ones. Measure cost by the `capability` tag, not by service, so the slices add up again.
- **A guardrail blocks a fair case.** Give a written exception with an end date (Azure Policy supports exemptions with an expiry date). If the same exception keeps coming back, the policy has a bug.

> **Mini-challenge:** A team lead asks, "Why have office hours for the e-signature service? Just add a policy." What can a policy not see here?

<details><summary>Answer</summary>

The service does not live in NexaCorp's Azure at all, so Azure Policy never sees it. Someone buys it with a card and sets it up on the seller's website. These are contract and settings questions, outside the cloud controls:

- where the data is stored;
- who the sub-processors (other companies that handle the data) are;
- whether there is a data-processing agreement.

That is why an outside service that holds customer data is a review trigger. It is also why one hidden tool from week 1 could store emails outside the EU and nothing warned anyone.

</details>

### TOGAF, demystified

"Are we doing TOGAF?" Seema asks. She has seen the word in a consulting company's proposal. "And is it expensive?"

"We take a few good habits from it," you say. "They cost us almost nothing. It gets expensive when somebody wants to do all of it."

**In plain English:** TOGAF is a big book of methods for enterprise architecture. It does not belong to any one seller. Nobody uses all of it. Good architects take a few habits and shared words from it, and leave the rest.

**The everyday analogy:** it is like the 600-page manual that a hotel chain gives every new head chef. The hygiene rules and the habit of preparing ingredients first are very valuable. But cooking every recipe in order before serving one guest would close the restaurant. Hygiene rules are law, of course, and TOGAF is not. No regulator requires it, although some buyers ask for TOGAF-certified staff.

**TOGAF** is The Open Group Architecture Framework. The current version is **the TOGAF Standard, 10th Edition**, published by The Open Group in 2022. Unlike older versions, it is **modular** (in separate parts).

It has a stable core called the **Fundamental Content**, and a set of **Series Guides** on topics such as agile, security or digital change. You choose the guides that fit you.

Most people who say "TOGAF" mean three ideas from it:

1. the **ADM** (Architecture Development Method), a repeating cycle from "where are we?" to "we got there";
2. the **four architecture domains** (areas), usually remembered as **BDAT**;
3. **architecture principles** written in a fixed four-part form.

Two more names are worth knowing: the **Architecture Repository** and the **Enterprise Continuum**. We cover all five.

#### The ADM in plain English

The ADM is a loop of phases (steps) with **Requirements Management** in the middle. Every phase can add requirements, and every phase reads them. This is the loop in simple words.

| Phase | TOGAF name | Plain English | What it looks like at NexaCorp in an agile cloud company |
|---|---|---|---|
| Preliminary | Preliminary | "How will we do architecture here?" | The EA charter, the principles, the review triggers. One week, not one quarter. |
| A | Architecture Vision | "What are we trying to change, and why should anyone care?" | A one-page vision for a change, for example "one payments platform for premiums and shop payments". |
| B | Business Architecture | "Which business capabilities and value streams does this touch?" | The capability map and value streams from [Chapter 2](#ea-capabilities). |
| C | Information Systems Architectures (Data and Application) | "Which applications and data are involved, and who owns them?" | Linking applications to capabilities, data ownership, how systems connect. |
| D | Technology Architecture | "What platforms and infrastructure will it run on?" | Landing zones, the paved road, the approved technology list. |
| E | Opportunities and Solutions | "What are the options, and which pieces of work deliver them?" | Build vs buy vs reuse, from [Chapter 4](#ea-build-buy). Possible epics (large work items). |
| F | Migration Planning | "In what order, at what cost, with what risk?" | A roadmap in waves (steps), from [Chapter 5](#ea-tech-strategy). A request for money. |
| G | Implementation Governance | "Is what is being built really what we agreed?" | Guardrails, fitness functions (automatic design checks), small check-ins. Not an approval gate. |
| H | Architecture Change Management | "The world changed. What do we look at again?" | New ADRs that replace old ones, an updated tech radar, a new roadmap plan. |
| Centre | Requirements Management | "Keep a current list of what we need and why." | A list in Azure Boards or GitHub Projects, linked to ADRs. |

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

The diagram does not show the most important thing: **speed**. TOGAF never said that each phase should take a quarter. You can run the ADM in a week for a small change and in months for a merger (two companies joining).

Your NexaCorp version runs the full loop once a quarter for the whole company, and many small versions for single decisions.

> **Watch out!** The most common TOGAF failure is using the ADM as a waterfall (strict steps in order). People finish phase B before anyone may think about phase D. Modern teams move back and forth between phases all the time. The value of the ADM is as a **checklist of questions**, not a list of approvals.

**Worked example: the ADM in one week.** In week 2 you use the loop as a checklist to fix the hidden storage account from the war stories below. Each phase gets one line, not one document.

| Phase | The question, answered |
|---|---|
| A · Vision | Partner uploads stay private, in the UK or EU, with a named owner |
| B · Business | Capability: add a new customer. Owner: the *Get covered* value stream |
| C · Data and applications | Scanned identity documents, very sensitive personal data; one upload service, not two |
| D · Technology | A storage account in an application landing zone, private access only |
| E · Options | Move the account, or use the partner's own upload website. Moving wins: less data is shared |
| F · Migration | Copy, move the partner to the new one, then delete the old copy under the agreed rule for keeping data |
| G · Governance | The "no public storage" policy, in audit (report only) now and deny (block) later |
| H · Change | Look again if partner volume grows ten times, illustratively |

Five working days, eight lines, and no phase forgotten by accident.

> **Boundary check:** the ADM tells you which questions to ask, never what the answer is. It also does not tell you how deep to go. For a cache, phases B and F are one word each. For combining the payment systems, each phase is weeks of work. You choose the depth, not the method.

#### BDAT: the four domains

TOGAF splits architecture into four domains. The short name **BDAT** is easier to remember than TOGAF's words.

**The everyday analogy:** a full check of a house. How the family lives in it is business. The rooms are applications. The pipes and wires that carry things between rooms are data. The base and walls are technology. A wet patch on a wall (technology) is often a leaking pipe (data) from a bathroom that nobody owns (business).

- **Business**: what the organisation does, how it is organised and how it creates value. Capabilities, value streams, organisation, processes.
- **Data**: what information the organisation holds, who owns it, how it moves and how it is protected.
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
      Ownership and lineage
    Application
      Two payment services
      ClaimFlow for claims
      LedgerOne core system
    Technology
      Azure landing zones
      AKS and Container Apps
      30 databases
```

The domains matter because most expensive mistakes cross more than one. The two payment services look like an *application* problem. In fact:

- it is a *business* problem: nobody owned the "collect money" capability;
- this caused a *data* problem: two sources of truth for payment status;
- this caused a *technology* problem: two technology stacks to secure for PCI DSS.

If you look at only one domain, you fix only the sign of the problem.

> **Boundary check:** BDAT has no box for security, cost or people, and these touch all four layers. Do not add a fifth domain for each one. Instead, ask the security, cost and ownership questions in every layer. The split helps you think. It is not a way to divide teams.

**Edge cases and exceptions:**

- **SaaS touches every layer.** ClaimFlow is an application, runs on the seller's technology and holds NexaCorp's data. You do not own its technology layer, but you still own the data and the exit plan.
- **AI mixes data and application.** A model trained on customer data is both. Treat it as an application with data lineage (history of where data came from). Then ownership and GDPR questions follow the training data ([Chapter 8](#ea-data)).

#### Architecture principles: the one TOGAF artefact everyone should steal

A **principle** is a long-lasting rule that guides many later decisions. TOGAF gives a really useful form for writing them:

- **Name**: short and easy to remember.
- **Statement**: the rule, in one sentence.
- **Rationale**: why it is good for the business, in business words.
- **Implications**: what changes because of it, including what it costs and what people must stop doing.

The **implications** are the part everyone skips and the only part that matters. "Data is an asset" sounds nice and changes nothing. "Every dataset has a named owner in the catalogue within 90 days, and data stores without an owner get no new users" is a real principle.

The test for a good principle is: **could a sensible team disagree with it?**

- "Systems should be secure" fails, because nobody wants insecure systems.
- "Buy before build for anything that does not make us different" passes, because many engineers would rather build.

A principle that nobody can disagree with cannot guide a decision.

**The everyday analogy:** rules in a shared flat. "Be considerate" settles nothing. "Whoever cooks does not wash up" settles the argument before it starts. Someone could sensibly have chosen the opposite rule.

**Worked example.** In month 3, Amit's team suggests building its own notification (message sending) system. Without principles, that is a two-hour argument about Kafka. With principle P2, it takes ten minutes.

The capability map marks "notify customers" as commodity (a standard thing anyone can buy). So building needs an RFC that explains why NotifyHub cannot do the job. The team can still win, but now they argue about the business, not about personal taste. [Chapter 4](#ea-build-buy) follows this to the end.

**Edge cases and exceptions:**

- **Principles clash.** P2 says buy, P4 says follow the rules by default, and the cheapest SaaS stores data outside the EU. Publish an order of priority (for example, safety before speed, and speed before cost). Then the clash is settled by a rule, not an argument.
- **A principle that nobody enforces slowly fades.** If no pipeline, policy or review ever checks it, within a year it is only nice words. Each card's implications should name at least one way to check it.

> **Mini-challenge:** Which of these passes the disagreement test? (a) "Systems must be reliable." (b) "Services that customers use run in two regions; internal tools run in one." (c) "We value simplicity."

<details><summary>Answer</summary>

Only (b). A sensible team could argue that internal tools need two regions too, or that one region is enough for some customer services. So the rule really decides something and has a cost. Nobody argues against (a) or (c), so they cannot settle any real decision.

</details>

NexaCorp's eight principles, written as filled-in cards, are in the templates section. This is the overall shape of the set.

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

The **Architecture Repository** is TOGAF's name for "where all the architecture material is kept": principles, standards, models, model designs, decisions and governance records. In 2026, it does not need to be a special product. At NexaCorp it will be:

- a Git repository (code storage) for principles, standards and ADRs, shown as a website;
- an EA tool for the capability map and the list of applications (see the Azure section);
- Azure Boards or GitHub Projects for the work.

The **Enterprise Continuum** is TOGAF's way of saying that architecture material ranges from very **general** (industry models that fit anyone) to very **specific** (NexaCorp's own payments design). Reuse from the general end before you invent at the specific end.

In practice: before you design an insurance data model from nothing, check if an industry model exists. Before you design a landing zone, start from Microsoft's.

> **Aha!** You never need to say "Enterprise Continuum" aloud. You only need the habit it describes: **reuse, then adapt, then invent**, in that order.

> **Boundary check:** a repository is only as good as its most recent update. Using Git, an EA tool and a work tracker together is fine. But each kind of information needs exactly one home and one owner. Two copies of the capability map will disagree within a quarter.

#### Keep, adapt or throw away

This is the judgement for a modern, agile, cloud-first company of NexaCorp's size.

| TOGAF idea | Verdict | Why, and what to do instead |
|---|---|---|
| ADM as a checklist of questions | **Keep** | It stops you forgetting the data, the migration plan or the change process. |
| ADM as a waterfall with approval gates | **Throw away** | Move between phases. Use the ADM for the whole company each quarter, and in small form for decisions. |
| BDAT domains | **Keep** | Shared words for "which layer is this problem really in?". |
| Architecture principles in name, statement, rationale, implications form | **Keep** | The most reusable item. Eight to twelve, no more. |
| Capability-based planning | **Keep** | It is how you talk to the board. Chapter 2 is built on it. |
| Requirements Management at the centre | **Adapt** | Use your normal work lists. Do not build a separate requirements database. |
| Architecture Repository | **Adapt** | Git plus an EA tool plus your work tracker. Not a SharePoint folder where files are forgotten. |
| Enterprise Continuum | **Adapt** | Keep the habit of reuse; drop the words. |
| Architecture Board | **Adapt** | Keep a small group for rare, big decisions. Make it advisory (it advises), with fixed time limits, and fast. See [Chapter 11](#ea-leading-influence). |
| Architecture Compliance reviews | **Adapt** | Replace most of them with automatic guardrails and fitness functions. |
| Full content metamodel (list of everything tracked) with dozens of item types | **Throw away** for now | Start with five types: capability, value stream, application, data domain, team. Add more only when needed. |
| Formal Architecture Contracts (signed agreements) for every project | **Throw away** | An ADR and a guardrail do the same job with a tenth of the paper. |
| Full documents of the current and target systems before any change | **Throw away** | Document only the part you are changing, when you need it. |

> **Ivory tower alert:** A clear sign of TOGAF gone wrong is its words appearing in talks with engineers. If a team lead must learn "Phase C deliverable" to get a database, you have failed. TOGAF is your thinking tool. Speak to teams in their words.

> **Boundary check:** this judgement is for an agile, cloud-first company of about 260 engineers that builds most of its own software. In a different situation, it changes. A government department that buys from outside suppliers may rightly keep formal Architecture Contracts. The contract *is* its only power over another company's delivery team.

> **Mini-challenge:** The consulting proposal that Seema saw offers "a 12-week TOGAF baseline of the full current-state estate" (a description of all current systems) before any change. What do you tell her?

<details><summary>Answer</summary>

Something like: "We would pay for 12 weeks of documents that are out of date when finished, and nothing changes for customers. Instead, we describe only what each change touches, starting with payments, when we need it. The capability map at levels 1 and 2 takes weeks, not a quarter. It is the one starting description worth having." This is the "full documents before any change" row of the table, in a CFO's words.

</details>

### ArchiMate and C4: drawing so others can read it

A box-and-arrow drawing often means something only to its author. A modelling notation is an agreed set of shapes and words. Interviewers ask which one you use, and why.

**The everyday example:** an electrician in any town can read a wiring plan, because the symbols are agreed. A sketch on a napkin needs its artist to explain it.

Two are worth knowing.

- **ArchiMate** is The Open Group's modelling language for enterprise architecture. It links business services and processes to applications and the technology under them. ArchiMate 4 came out in April 2026, so check which version your tool uses.
- **C4** describes one software system at four zoom levels: context, containers, components and code. A container here means a separately running part, such as a web app or a database.

This table shows which one fits which question.

| Question | Use |
|---|---|
| Which business services stop if this platform fails? | ArchiMate |
| How does the payments system work inside? | C4 |
| What must we change to reach next year's target? | ArchiMate |
| Where should a new developer start? | C4, levels 1 and 2 |

**How to use ArchiMate without drowning in it:**

1. Start from a question somebody has asked.
2. Pick a few element types, for example business service, application component and technology node.
3. Draw one view for one reader, with a title that states the question.
4. Keep the model in one tool, so views share the same elements.
5. Give every part of the model an owner and a review date.

For illustration, NexaCorp's first view has three rows: "Take a premium payment", the two applications behind it, and the database they share. Seema can read it in a minute, and the shared database is now easy to see.

**When to use it:** ArchiMate helps in large or regulated organisations that must trace a change across many teams. **When not to:** a small company usually needs only C4 pictures, a capability map and decision records. A full model that nobody updates is worse than no model.

**The common mistake** is to model everything first and ask questions later. You get hundreds of boxes and no decision. The second is to show the raw model to executives. Turn it into one simple picture in their words.

### Checking architecture health with fitness functions

**In plain English:** an architecture promises qualities, such as "fast" or "modules stay separate". A **fitness function** is a fact-based check that such a quality still holds. It is automatic where possible.

**The everyday example:** a car doesn't wait for the yearly service to tell you the oil is low. A light comes on when the value crosses a line.

The idea comes from the book *Building Evolutionary Architectures*. To make one:

1. Choose a quality that matters to the business.
2. Turn it into a statement you can test, with a limit.
3. Choose where to check it: in the build, or in production.
4. Name who acts when it fails.

These rows are examples, with limits for illustration.

| Quality | Check | Where |
|---|---|---|
| Modules stay separate | No code calls the payments database except the payments module | Build |
| Checkout is fast | 95 of 100 checkouts finish within 400 ms | Production |
| Old system isn't growing | No new callers of the old core system | Build |
| Systems are supported | No service runs on an unsupported runtime | Weekly scan |

A handful of such checks gives you a picture of **architecture health**: how many pass, which ones are getting worse, and which exceptions have passed their end date.

**When not to automate:** some qualities, such as "easy to understand", need people. Review them on a schedule and write down what you saw.

**The mistake people make:** they create forty checks that nobody owns. Teams learn to ignore the red ones. Start with a few that someone will really act on.

### EA operating models: centralised, federated, embedded

An **operating model** answers three questions: where do architects sit, who do they report to, and who has the final say? There are three common types.

**The everyday analogy:** groups of restaurants.

- A central kitchen cooks for every branch (centralised).
- A franchise lets each branch cook, while a small brand team sets menu rules and suppliers (federated).
- A group of independent chefs shares tips over a drink once a month (embedded).

But restaurants rarely share one bill and one customer database. Your 22 teams do. So "independent chefs" stops working sooner in software.

| Model | How it works | Strengths | Weaknesses | Use it when |
|---|---|---|---|---|
| **Centralised** | One EA team owns architecture for the whole company. Teams come to it. | Consistency. A clear owner for standards. Easy to see all projects. | Becomes a blockage. Moves away from reality. It usually fails as an ivory tower. | Small organisations (under about 50 engineers), heavy regulation with few products, or a short reset after disorder. |
| **Federated** | A small central EA team owns principles, the capability map and decisions that affect everyone. Domain and solution architects sit in the business areas and own their designs. | Close to delivery but still consistent. Grows well. | Needs strong shared habits or it breaks apart. Architects in the areas have two bosses to please. | Medium to large organisations, about 150 to 2,000 engineers with several business lines. |
| **Embedded** | No separate EA team. Staff engineers and tech leads inside teams do architecture, with a light community group. | Fast. No handing work between groups. Architects stay technical. | Nobody sees all projects together. Duplicates grow. Hard to talk to the board. | Start-ups and growing companies up to about 100 to 150 engineers, or one product with one platform. |

NexaCorp has 260 engineers in 22 teams across insurance and payments. It is a typical **federated** case. The old EA team tried to be centralised at the wrong size, so it failed.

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

The team sizes are simple guides, not laws. What really decides is **how many separate decisions are being made that should fit together**. For example, the colour of a button belongs to one team. The way a customer logs in touches many of them. One product with 150 engineers can stay embedded. Three regulated business lines with 150 engineers probably cannot.

Your NexaCorp federated model looks like this:

- **Core EA team** (you, plus two later): principles, capability map, company-wide roadmap, the way decisions are made, the review triggers.
- **Domain architects**, who keep their current managers: a security architect under Sanjay, a data architect under Nisha (Head of Data), a cloud architect under Ritu.
- **Solution architects or senior tech leads** for each value stream: one for *Get covered*, one for *Get paid*, one for *Make a claim*.
- **Staff engineers** across the teams, who join the monthly architecture community group.

"So my data architect works for you now?" Nisha asks.

"No. You keep the architect, and the data decisions stay with you."

"And when we two disagree?"

"Then we open the charter and read who decides. If it isn't in there, that's my mistake, and I write it down the same day."

> **Watch out!** "Federated" can become an excuse for "nobody is in charge". In the EA charter, write exactly which decisions the core team owns. At NexaCorp it is three: the principles, the review triggers and any decision that changes which team owns a capability.

> **Boundary check:** an operating model is about who may decide, not who reports to whom. Moving architects on the organisation chart changes nothing if nobody has written who decides what. No operating model can replace a missing platform team. Federated EA without paved roads is only a group of reviewers. [Team Topologies in one page](#ea-capabilities/h-team-topologies-in-one-page) covers the team shapes that make it work.

**Edge cases and exceptions:**

- **Two bosses.** The security architect reports to Sanjay but serves the teams. Sometimes a team's deadline and Sanjay's priority clash. The charter must say who decides. Otherwise the architect decides, quietly and differently each time.
- **A bought company arrives with its own architects.** NexaCorp bought three companies in four years. Give each one a division lead inside the federation for a fixed period. Then move them into the domains.

> **Mini-challenge:** NexaCorp buys a lending start-up with 60 engineers, one product and its own platform team. Which model fits *that unit* in its first year? What one thing do you require from day one?

<details><summary>Answer</summary>

Embedded. One product, about 60 engineers and a working platform team is the typical case. Forcing NexaCorp's federation on it would slow it with no benefit.

The one thing you require is the guardrails. Its subscriptions go under NexaCorp's management groups and policy at once. GDPR and the CISO's responsibility do not wait for the companies to join fully. Freedom inside, safety rules around.

</details>

### Measuring EA value

In week 3, Seema asks you in a corridor: "What is the return on an EA team?" Suppose you cannot answer. Then your team will be cut in the next bad year, and it will deserve it.

**In plain English:** EA is worth its cost only if teams get good answers faster and the company stops wasting money. So measure those results, not how busy the architects look.

**The everyday analogy:** you judge a hospital emergency department (A&E) by how long patients wait and how many come back worse. You do not judge it by how many forms the nurses filled in. A department that fills more forms is usually worse.

The trap is measuring **activity**: number of reviews held, documents written, diagrams drawn. Those numbers go up when EA is getting worse. For example, a board that holds twice as many reviews looks twice as busy. The team lead with the database request is still waiting. Measure **outcomes** (results) instead. These are the six that NexaCorp will track.

| Metric | What it measures | How to measure it | Baseline in week 1 | Year-1 target (illustrative) |
|---|---|---|---|---|
| **Architecture decision lead time** | How long a team waits for an architecture decision | Time from first request to an Accepted ADR, from Azure Boards or GitHub | Median 9 weeks | Median 5 working days for office hours, 3 weeks for RFCs |
| **Decision latency (delay) on the big ones** | How long the company takes on decisions across teams | Age of open RFCs and of decisions stuck between VPs | The ledger database argued about twice, with no record | No RFC across teams open more than 6 weeks |
| **Duplicate spend avoided** | Money not spent building or running the same capability twice | Add up avoided build cost and removed running cost from combining systems, agreed with Finance | Unknown | Agreed figure in the annual report, approved by Finance |
| **Paved road adoption** (use) | Whether teams choose the easy path | Share of new services and data stores created from templates and modules | Under 10% | Over 70% |
| **Guardrail coverage** | How much safety is automatic | Share of subscriptions under the landing zone with the group of policies applied | 0 of 7 hidden subscriptions | 100% |
| **Delivery flow** | Whether teams are faster overall | DORA metrics (delivery measures): how often you release and how long a change takes | Different for each team | Improving trend for most teams |

Three notes on this table.

**First, decision lead time is the main number.** It proves you are not the ivory tower. It also directly affects DORA's change lead time (from commit to production). If a team waits nine weeks for a database decision, that change takes at least nine weeks.

**Second, "duplicate spend avoided" must be agreed with Finance.** Engineers love to claim savings. CFOs often ignore those claims. Make Seema's team own the number with you, use their method, and count it only when the old system is really switched off.

**Third, do not claim too much.** DORA metrics improve for many reasons. Use them to check health, not to show off.

> 🔗 **Deep dive:** [Services · Ch 11 · FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters) covers two things. It gives the business case for unit economics, such as cost per order. It also shows how to put a number on cloud waste. NexaCorp's own version is [Chapter 6](#ea-finops).

This is how decision support should feel to a team, once it works. The whole exchange takes five working days.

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

In this picture, the architect's job is to find the existing answer, connect the right expert and keep to the time promise. It is not to decide for the team.

> **Try this Monday:** Collect the last ten architecture requests from wherever they are (email, Teams, a SharePoint list). For each, write the date it was asked and the date it was decided. Now you have a starting figure for decision lead time. It will probably be your most convincing slide of the quarter.

**Worked example: the baseline.** You do exactly that. Ten old requests, sorted by weeks from question to answer: 3, 5, 7, 8, 9, 9, 11, 14, 19 and 23.

- The median is the average of the fifth and sixth values: (9 + 9) ÷ 2 = **9 weeks**.
- The mean is 108 ÷ 10 = 10.8 weeks. The 23-week Redis cache pulls it up.

Report the median as the main number. Report the slowest one or two separately (the tail), because people tell stories about those.

> **Boundary check:** people can cheat every measure here. Decision lead time falls quickly if you reject everything fast, or quietly change what "decided" means. Add a quality measure, such as how many ADRs are replaced within six months. Also count hidden subscriptions, which shows the requests that never reached you.

**Edge cases and exceptions:**

- **Requests you never see.** Requests that went around you never appear in lead time. So the old ARB looks better than it was. Count new unmanaged subscriptions and SaaS bills too.
- **When does the clock start?** At the first Teams message, or at the formal form? Take the earliest time you can find and always use the same rule, or the trend means nothing.

> **Mini-challenge:** By month 4, median decision lead time has fallen from 9 weeks to 4 days, but two new hidden subscriptions have appeared. What is the most likely reason, and what do you check first?

<details><summary>Answer</summary>

The decisions you *do* see are fast, but some teams still do not come to you. Maybe a trigger is unclear, or there is no paved road for what they need. Check what runs in the two subscriptions.

It tells you which road to build next. Lead time measures the official way. Shadow IT measures whether people use it.

</details>

### What the EA team actually spends its time on

When you know what EA is for, the calendar follows. This is how the core team plans to use its time in quarter 1, compared with the old team. The shares are illustrative, from your own diary plan. They are not an industry standard.

```mermaid
pie title Core EA team time in quarter 1, illustrative
    "Office hours and decision support" : 30
    "Paved road and guardrails with Platform" : 25
    "Capability map and portfolio view" : 20
    "Executive communication" : 10
    "Mentoring staff engineers" : 10
    "Formal reviews" : 5
```

The old team spent most of its time writing the target document and running reviews. The new plan puts 55% into two things that teams feel this month: answers within days, and paved roads they can use.

## Boundaries, trade-offs and anti-patterns

Not every company needs a formal architecture team. It can help, and it can stand in the way.

**Think of it like this:** a small village needs no planning office. A growing city soon does.

> [!TIP]
> Automate a rule if you can. A safety check that runs by itself is quicker than a meeting.

### When to use a formal EA function

Read the third column and look for your own company. One of these is enough to start the talk.

| Trigger | Typical size or stage | What it looks like | EA response |
|---|---|---|---|
| **Duplicate builds** | About 8 to 10 teams and more | Two teams build the same service without knowing. NexaCorp's payments. | A capability map and a list of applications. Chapter 2. |
| **Technology sprawl** (too many kinds) | About 100 engineers and more | Many databases, frameworks or clouds with no good reason | A tech radar and an approved list. Chapter 5. |
| **Regulatory scope** (legal duties) | Any size in payments, insurance, health or finance | PCI DSS, GDPR, SOC 2 or AI Act duties that affect many teams | Guardrails as code and clear data ownership. Chapters 7 and 8. |
| **Cost that nobody can explain** | Cloud bill growing faster than income | The board asks "what are we paying for?" and nobody can answer | Tags by capability, unit economics. Chapters 2 and 6. |
| **Executives who cannot follow technology decisions** | Series B (a later investment round) onwards, or any listed company | Engineers and the board do not understand each other | Planning by capability and writing for executives. Chapters 2 and 9. |
| **Mergers, buying companies or a platform change** | Any size | Two sets of systems to combine, or a move to cloud | A temporary, more central EA effort with a clear end date. |

### When NOT to use it, or to use much less of it

"Should I hire an enterprise architect too?" the founder of a small start-up asks you.

"How many engineers do you have?"

"Twelve. We all sit at one table."

"Then you don't need me. If somebody picks a strange database, the other eleven hear about it at lunch."

| Situation | Why heavy EA hurts here | What to do instead |
|---|---|---|
| A start-up under about 50 engineers, still looking for a product that customers want | The design will change every quarter anyway. Rules slow learning. | A few principles, some ADRs, one senior engineer who cares about the big picture. |
| One product with one platform team that already has a good paved road | The platform team already does EA's job through its product | Embedded model. Add a principal engineer, not an EA team. |
| Teams with excellent DORA metrics and little duplication | You would fix something that is not broken | Watch the numbers. Act only where they get worse. |
| A crisis that needs a decision this week | Process makes it worse | Decide, write a short ADR afterwards, check it in a month. |
| Experiments and short trials | Reviews stop people exploring | A sandbox (test) subscription with strict budget alerts and no customer data. |

### Hard boundaries and failure modes

| Failure mode | How it starts | How you spot it | The fix |
|---|---|---|---|
| **The ivory tower** | EA writes the target design alone and expects teams to follow | Long documents that nobody reads, more shadow IT | Design together with teams. Measure decision lead time. Deliver paved roads. |
| **The review bottleneck** | Everything needs approval "just to be safe" | A queue of weeks. Divya's "architecture bottleneck" comments. | A short list of triggers, office hours, ADRs owned by teams. |
| **Framework theatre** (for show) | TOGAF, or any method, is used in full | Documents that exist for the method, not for a decision | Keep, change or drop. Every document must help a decision. |
| **The architecture astronaut** | Designs get more general and further from code | Diagrams with no owners, costs or dates | Every architect writes code, pairs or follows an on-call shift at least monthly. |
| **The absent architect** | Too much correction: "teams decide everything" | Duplicates and sprawl return, nobody sees the whole | Keep the three core decisions central. Keep the capability map up to date. |
| **Standards with no road** | A rule is written before the paved road exists | Teams ask for exceptions in almost every case | Build the road first, then make it the rule. |
| **Measuring activity** | Success is counted in reviews held | Busy architects, slow teams | Measure only results: decision lead time, duplicate spend avoided. |

> **Mini-challenge:** Name the failure from the signs. After six months, the core EA team has three architects and office hours are always full. Everyone says the architects are "really helpful". But teams still wait two weeks for answers to the same four questions.

<details><summary>Answer</summary>

**Standards with no road**, and a little **measuring activity**. Busy, popular office hours that answer the same questions again and again show a problem. The answers never became paved roads or guardrails. Turn the four repeated questions into a template, a module or a policy, and the queue disappears.

</details>

> **Ivory tower alert:** If you hear yourself say "they should have asked us first", stop. Ask why asking you first was not the clear, fast and pleasant thing to do. The answer is your next improvement.

### How to choose

Use this rule:

> **Automate it if you can. Pave it if you can't. Review it only if it is big, new or hard to undo. Measure everything by how fast teams get a good answer.**

For the operating model: **use embedded below about 100 engineers. Use federated from about 100 to a few thousand. Use centralised only as a temporary reset, with an end date written in the charter.**

## Templates and artefacts

These are filled examples you can copy: principle cards, a one-page charter and a 90-day plan.

### Template 1: architecture principle cards (eight, filled in)

Copy these into your principles repository, one file for each principle. Each has an owner and a review date, because principles with no owner go out of date.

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
- Ownership is registered in the data catalogue within 90 days of creation.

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

> 🔗 **Deep dive:** Principle P8 uses the strangler fig and anti-corruption layer patterns. They are covered in [Design Patterns · Ch 6 · Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig) and [Design Patterns · Ch 6 · Pattern: Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer).

### Template 2: the EA charter

One page. If it does not fit on one page, it is not a charter.

```markdown
# NexaCorp Enterprise Architecture charter

**Version:** 1.0 · **Sponsor:** Vikram, CTO · **Owner:** Principal / Enterprise Architect · **Review:** every 6 months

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

These are your first 90 days. Publish the plan on the wiki so everyone can check that you do it.

```markdown
# 90-day plan: Enterprise Architecture at NexaCorp

## Days 1–30 · Listen and stop the bleeding
- [ ] Interview all 22 team leads and the 7 senior leaders (30 minutes each). Ask: "What decision are you waiting for?"
- [ ] Baseline decision lead time from the last 20 requests.
- [ ] Close the old ARB queue: decide, delegate or decline all 18 requests within 3 weeks.
- [ ] Publish the six review triggers and start office hours.
- [ ] With Ritu, bring the 7 shadow subscriptions under the landing zone management groups.
- [ ] Draft the 8 principles with 3 staff engineers; share for comment.

## Days 31–60 · Make the map and the first road
- [ ] First capability map, L1 and L2, with Product and Finance (Chapter 2).
- [ ] Application inventory against the map: find every duplicate.
- [ ] Tagging policy for capability and cost centre in audit mode.
- [ ] First paved road item with Platform: secure database module.
- [ ] ADR template and repository live; first 10 ADRs written with teams.

## Days 61–90 · Show value in business language
- [ ] Present the payments duplication and options to Rajesh and Seema on one page.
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

> **Try this Monday:** Do this before you write any principle. Send one question to every team lead: *"What architecture decision are you waiting for right now, and since when?"* The answers show you where to start better than any method.

## The Microsoft and Azure ecosystem

You do not need one "EA product". You need a few tools, linked together, that each hold one kind of information. This is how NexaCorp matches the ideas of this chapter to Microsoft tools and a few specialist tools.

| EA concept | Tool | What it holds | Notes |
|---|---|---|---|
| How an organisation adopts cloud | **Cloud Adoption Framework (CAF)** | Guidance for strategy, plan, ready, adopt, govern, manage | Microsoft's guide for the organisation side of cloud. Its method names have changed over time, so check the current docs. |
| What "good" looks like for one application | **Azure Well-Architected Framework (WAF)** | Five pillars: reliability, security, cost optimization, operational excellence, performance efficiency | Teams can use the assessments to check themselves. Do not use them as an EA gate. |
| The base for guardrails and paved roads | **Azure Landing Zones** with **management groups** | Platform and application landing zones in levels of management groups | Ritu's Platform team owns it. Accelerators (ready-made code) exist in Bicep and Terraform, with Azure Verified Modules; check the current names. |
| Automatic rules | **Azure Policy** | Rules and groups of rules with effects such as audit, deny, modify, deployIfNotExists and append; exemptions | The implications of the principles become policy. Chapter 7 explains in detail. |
| State of security | **Microsoft Defender for Cloud** | Secure score, recommendations, the regulatory compliance dashboard | Gives Sanjay one view of all subscriptions, including the hidden ones once they are managed. |
| Identity | **Microsoft Entra** | Who people and programs are; groups that match teams | Team groups in Entra become the "owner" in tags and in Azure RBAC (access rights by role). |
| Data ownership | **OneLake catalog**, **Microsoft Purview** | The catalogue with owners; classification and sensitivity labels | Principle P5 is applied here. Check current product names. Chapter 8 covers it. |
| Seeing costs | **Azure Cost Management** and the **FinOps toolkit** | Spending by tag, budgets, alerts, exports, FinOps hubs | Principle P6 is applied here. Chapter 6 covers it. |
| Capability map and list of applications | **SAP LeanIX** or **Ardoq** | Capabilities, applications, owners, lifecycle, links | Specialist EA repository tools. Both model capabilities and applications. Features and connections change, so check the sellers' current docs. A spreadsheet is fine to start. |
| Decisions and their history | **GitHub** (repos, pull requests, Discussions, Projects) or **Azure Boards** | ADRs as Markdown files in repos, RFC discussions, the list of decisions waiting | Use the one your teams already use. NexaCorp uses GitHub for code and ADRs, and Azure Boards for planning all projects. |

Follow one principle from the goal to the proof: P6, *Every resource has an owner and a cost*.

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

The left side is what you *want*. The middle makes it *true* without anyone needing to remember. The right side is how you *prove* it to Seema and Sanjay, and how the remaining problems become work items.

**A first guardrail, in practice.** Before any clever work, NexaCorp applies a small group of policies at the top management group. It starts in **audit** mode (report only), so nothing breaks:

| Rule | Policy approach | Starting effect | Later effect |
|---|---|---|---|
| Resources must be in approved regions | Built-in allowed-locations definition | Audit | Deny |
| Storage accounts must not allow public access | Built-in storage public-access definition | Audit | Deny |
| Resource groups must have `owner-team`, `capability` and `cost-centre` tags | Built-in require-a-tag definitions | Audit | Deny for new resource groups |
| Resources copy tags from their resource group | Built-in inherit-a-tag definitions | Modify | Modify |
| Diagnostic settings (logs) go to the central Log Analytics workspace | DeployIfNotExists definitions | DeployIfNotExists | DeployIfNotExists |

The exact names of built-in definitions change. Look them up in the Azure Policy built-in list; do not copy names from a blog. The order matters more than the names: **audit, communicate, fix, then deny**.

> **Boundary check:** a deny effect blocks create and update requests. It does not change what already exists. Existing resources only show as non-compliant (breaking a rule) until someone fixes them. Modify effects reach existing resources only through a remediation (repair) task. Policy also reaches only subscriptions inside your management groups, which is why the hidden subscriptions come in first.

> **Mini-challenge:** Ritu changes "storage accounts must not allow public access" to deny. Is the hidden account from the war story below now safe?

<details><summary>Answer</summary>

No, for two reasons.

- If its subscription is not under the management groups yet, the policy never sees it.
- Even when it is, deny only stops new or changed resources. The old account stays public and marked non-compliant until someone repairs it.

Running audit first shows you exactly which accounts those are.

</details>

> 🔗 **Deep dive:** Management groups and policy let you manage many team subscriptions without slowing anyone. See [Services · Principal interview · Q54 · thirty teams want their own subscriptions](#services-interview-principal/h-q54-thirty-teams-each-want-their-own-azure-subscriptions-how-do-you-govern-that-without-slowing-them-down). For policy guardrails for services, see [Services · Ch 10 · Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance).

**Where the Well-Architected Framework fits.** WAF helps an EA team that wants to support teams, because teams can check quality *by themselves*. Do not review a team's design. Ask them to run the right Well-Architected assessment and bring the two worst findings to office hours.

They learn more, and you spend 30 minutes instead of three hours.

> 🔗 **Deep dive:** A full Well-Architected review of a live system is in [Services · Ch 11 · The Well-Architected review](#services-scale/h-11-the-well-architected-review).

**Decision tracking in GitHub and Azure Boards.** A simple set-up that works:

- ADRs are Markdown files in each team's repository under `docs/adr/`, plus a central `architecture` repository for decisions that affect many teams.
- RFCs are pull requests to the central repository, discussed in the pull request or in GitHub Discussions.
- A GitHub Project (or an Azure Boards query) tracks open RFCs and their age. This is your **decision latency** measure.
- Office hours requests are issues with a template. So decision lead time is measured automatically, from creating the issue to merging the ADR.

> **Watch out!** Do not buy an EA repository tool in week 1. The tool will happily store a capability map that nobody agrees with. First agree the map on a whiteboard and in a spreadsheet. Show that it helps in one talk with an executive. *Then* move it into LeanIX, Ardoq or another tool.

## War stories

In all three stories, everybody meant well. Look for the small step that was missing.

> [!IMPORTANT]
> A target design needs a funded first step. Without one, it looks like progress when there is none.

> **War story: the 40-page document that cost a year.** NexaCorp's *Target State Architecture v3.2* named one event bus for the whole company. Technically it was right. But it did not say who would build it or when. So teams waiting for "the bus" each built a temporary queue. Fourteen months later there were four messaging technologies in production. People ignored the document, but it still did harm: leaders believed the problem was solved. **Lesson:** a target design without a funded first step is worse than none, because it looks like progress when there is none. Always deliver the first part of the road together with the map.

> 🔗 **Deep dive:** When NexaCorp finally chooses a broker, the technical comparison is in [Messaging · Ch 7 · Choosing a broker — The five questions, in order](#messaging-choosing/h-the-five-questions-in-order). The EA decision is about *how many* brokers and *who owns the platform*. The messaging track covers *which one*.

> **War story: the review queue that created the risk it should prevent.** One hidden subscription from week 1 was made by one team. They had waited seven weeks for an ARB meeting about using Azure Blob Storage (file storage) for document uploads. They needed it for a partner launch. So they made a pay-as-you-go subscription and, "temporarily", a storage account that anyone could read. For four months, it held scanned identity documents of small-business owners. Nobody meant harm. The control process simply made the unsafe way faster than the safe way. **Lesson:** judge your rules by the risk they really remove, not the risk they claim to manage. A policy that blocks public storage everywhere would have stopped this at once.

> **War story: the architect who said yes too fast.** In month 2, you want to prove you are not the ivory tower. In office hours, a team asks to use a new document database "for this one service". You approve it. Three weeks later, two more teams point to your approval as an example. You have set a standard by accident. **Lesson:** helping teams does not mean always saying yes. Some decisions look local but set an example for others. A new data store technology is one example. That is exactly why review triggers exist. The fix was simple and made you humble. You wrote an ADR saying the decision applies to one service only. You also added a tech radar entry ([Chapter 5](#ea-tech-strategy)) marking the technology as *Assess*, not *Adopt*.

## Interview corner

"An enterprise architect is simply a more senior solution architect," a candidate says. The interviewer nods politely and stops writing. Talk about the view instead: how wide each role looks, and how far ahead.

**Q1. What's the difference between a solution architect, an enterprise architect and a staff engineer?**

They differ in height of view and in how far ahead they look. A solution architect makes one product or programme work from start to end, over weeks to quarters. An enterprise architect looks at all capabilities, applications, data and technology against the business strategy, over one to five years.

They design the system that makes decisions. A staff or principal engineer leads deep technical work while staying close to code. At NexaCorp I would say this.

The staff engineer decides how the payout service works. The enterprise architect decides whether we need one payout service or three, and who owns it. More in the [Tier 1 interview bank](#ea-interview-tier1).

**Q2. Is TOGAF still relevant?**

Parts of it are. I keep the ADM as a checklist of questions and the BDAT domains as shared words. I also keep principles in the name, statement, rationale and implications form, and planning by capability.

I change the architecture board into a fast group that gives advice. I replace most compliance reviews with automatic guardrails. I drop the waterfall way of using the ADM, very large baseline documents and contracts for every project.

The TOGAF Standard, 10th Edition is in separate parts exactly so you can choose what fits.

**Q3. How would you turn around an EA function that teams see as an ivory tower?**

First, listen: ask every team what decision they are waiting for, and record decision lead time. Second, empty the queue fast: decide, pass on or reject every open item. Third, reduce what needs review to a short list of triggers, and give the rest to teams with an ADR.

Fourth, build one paved road and one guardrail with the platform team, so teams see a benefit within a month. Last, measure results, above all decision lead time and duplicate spend avoided, and publish them.

See [Tier 3](#ea-interview-tier3) for the version as an executive situation.

**Q4. How do you measure the value of enterprise architecture?**

By results, not activity. My main measure is architecture decision lead time: how long a team waits for a good answer. Then delay on issues across teams, and duplicate spend avoided (method agreed with Finance, counted only when something is switched off).

Then paved road use, guardrail coverage and the DORA trend as a health check. Reviews held and documents written are the wrong measures.

**Q5. Centralised, federated or embedded EA: which would you choose?**

It depends on size and on how many separate decisions must fit together. Embedded below about 100 engineers. Federated from about 100 to a few thousand engineers with several business lines or regulated areas.

Centralised only as a short reset with a fixed end after disorder or a merger. For an insurance and payments company with 260 engineers, I choose federated. A small core owns principles, review triggers and capability ownership. Domain architects stay in Security, Data and Platform.

## Check your understanding

1. **What are EA's three tools, in the order you should reach for them?**

<details><summary>Answer</summary>

Guardrails and paved roads first (automate it if you can, pave it if you can't). Decision support only for big, new or hard-to-undo choices.

</details>

2. **The ARB clears four items a fortnight and has 18 waiting. How long does a new request wait?**

<details><summary>Answer</summary>

About 9 weeks: 18 items at two a week.

</details>

3. **What happens if you write "Data is an asset" as a principle?**

<details><summary>Answer</summary>

Nothing. Nobody can disagree with it, so it cannot settle a decision. Rewrite it with implications, as P5 does.

</details>

4. **Which would you choose for a 90-engineer, single-product company: centralised, federated or embedded?**

<details><summary>Answer</summary>

Embedded, with one principal engineer who looks at the big picture.

</details>

5. **Why report the median decision lead time rather than the mean?**

<details><summary>Answer</summary>

One unusual 23-week case pulls the mean up. The median shows the typical wait. Report the slowest cases separately.

</details>

6. **A policy set to deny is assigned today. What happens to non-compliant resources created last year?**

<details><summary>Answer</summary>

They keep running, marked non-compliant, until someone repairs them.

</details>

## Key takeaways

- **EA is city planning.** Build roads, write a short building code and run a helpful planning office. Do not design every house.
- **The four architect roles differ by height of view**, not rank. Staff and principal engineers are EA's best helpers.
- **Enablement is better than control** for most decisions: paved roads first, guardrails second, decision support only for big, new or hard-to-undo choices.
- **Shadow IT is a price signal.** Make the official way cheaper than the unofficial one.
- **TOGAF is a toolbox.** Keep the ADM as a checklist, BDAT, principles and planning by capability. Drop the waterfall and the paperwork.
- **A principle that nobody can disagree with cannot guide a decision.** The implications are the part that matters.
- **Choose the operating model by size.** Federated fits NexaCorp's 260 engineers and 22 teams.
- **Measure results.** Decision lead time is the number that proves you are not the ivory tower.

## Next steps

- [Chapter 2 · Business capability maps and value streams](#ea-capabilities)
- [Chapter 3 · Architecture decision records and RFC culture](#ea-adr-rfc)

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022): Fundamental Content and Series Guides, including the ADM, architecture principles and the Architecture Repository.
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019).
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022).
- Will Larson, *Staff Engineer: Leadership Beyond the Management Track* (2021) and staffeng.com.
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018).
- DORA research and reports, dora.dev.
- Michael Nygard, "Documenting Architecture Decisions" (2011), and adr.github.io.
- Thoughtworks Technology Radar, thoughtworks.com/radar.
- Microsoft Learn: Cloud Adoption Framework for Azure; Azure Well-Architected Framework; Azure Landing Zones. Also Azure Policy documentation and built-in definitions, and Microsoft Defender for Cloud regulatory compliance. Also Microsoft Purview, and Azure Cost Management and the FinOps toolkit.
- SAP LeanIX and Ardoq product documentation (check current features).
- The Open Group, [ArchiMate 4 Specification announcement](https://www.opengroup.org/The-Open-Group-Announces-ArchiMate%C2%AE-4-Specification) (2026).
- Simon Brown, [the C4 model](https://c4model.com/).
