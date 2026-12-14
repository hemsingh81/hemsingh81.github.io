---
title: Chapter 2 · Business capability maps and value streams
track: Enterprise Architecture
date: 2026-12-02
summary: How to describe what NexaCorp does as a three-level capability map, trace how value reaches customers through value streams, map 14 payment microservices onto both to expose duplication, turn it into heatmaps and investment decisions the board understands, and align 22 teams to value streams with Conway's law and Team Topologies.
---

## In short

A **business capability** is something the business does, described without saying *how* or *who*: "Collect payment", "Assess a claim", "Rate a risk". Capabilities change slowly. Org charts, applications and vendors change all the time. That stability is what makes a **capability map** the best translation layer between engineering and the board.

A **value stream** is the sequence of stages through which a customer gets value, such as *Get covered* or *Get paid*. Capabilities are the building blocks; value streams show how the blocks line up for a customer.

Put applications, teams and spend on top of both and you get **heatmaps**: where we pay twice, where the tech is rotting, where we're under-investing. That's how you answer a CEO's question such as "why do we have two payment services?" in his language rather than yours.

Finally, **Conway's law** says your systems copy your communication structure. So if you want one payments platform, you need a team structure that produces one. **Team Topologies** gives the vocabulary: four team types, three interaction modes and a hard limit called cognitive load.

## The organisational crisis

### Month 1, Thursday: the board pack question

It's 17:52 on the last Thursday of **month 1**. You've cleared the old review queue, office hours are running and the first eight principles are out for comment. You're starting to feel useful, and you've just put your coat on.

Then **Anirudh Bhalla**, the CEO, forwards an email from a board member. It's one line, under a slide from the quarterly board pack that lists "Payments platform investment".

*"Why do we have two payment services? Is this why the cloud bill went up?"*

Anirudh adds one line of his own: *"Can someone answer this in English by Monday? I'm cc'ing Kamini, Sushant, Nitin and Mohit."*

You take your coat off again. Within four minutes Nitin and Mohit have both replied-all, each with a technical paragraph explaining why their service is the one that should stay. Neither paragraph contains a word the board member would recognise. You have one weekend to give the CEO a sentence he can say out loud.

### Friday, 09:00: two languages in one room

Sushant books a meeting room and gets everyone in it. The answers come quickly, and they're all true.

**Nitin Ahluwalia**, VP Engineering for Commerce, goes first. "Ours is `commerce-payments`. It runs on AKS with Azure SQL, it's event-driven, it handles card authorisation and 3-D Secure, and it integrates with the acquirer through a gRPC adapter. It was built for checkout on our merchant products, and it now takes premiums for policies bought online too. It's built for scale. The other one is basically a batch system."

**Mohit Chawla**, the engineering manager whose team built the other one, keeps his voice level. "Ours is `payhub`. It collects insurance premiums by card and Direct Debit. It's on Azure Functions and Cosmos DB, and it's not batch. It handles retries and dunning, which `commerce-payments` doesn't. And we couldn't wait nine weeks for the review board to tell us whether we were allowed to build it."

"We did wait," says Nitin. "We were approved in week ten. By then `payhub` was in production, and nobody on the board knew it existed."

Both take card payments for small-business insurance premiums. Both talk to the same acquirer. Both have their own refund flow, their own fraud rules and their own on-call rota.

**Kamini Sarin**, the CFO, has been taking notes. She puts her pen down. "I've heard about AKS, gRPC, Functions and Cosmos DB. I have not heard what it costs us to have two, what we'd save with one, or what the customer would notice. The board member's real question is whether we're spending money on the right things. Can anyone tell me what the £400K a month is buying, by what the business does?"

Silence.

You realise that nobody in the room can answer, because the company has no shared description of **what it does**. Engineering describes NexaCorp as services and clusters. Finance describes it as cost centres. The board describes it as customer acquisition, retention and margin. Product describes it as features. Four maps of the same territory, none of which line up.

```mermaid
flowchart LR
    subgraph eng["Engineering language"]
        E1["14 payment microservices"]
        E2["AKS, Functions, Cosmos DB"]
        E3["gRPC adapters, event bus"]
    end
    subgraph board["Board language"]
        B1["Customer acquisition cost"]
        B2["Merchant retention"]
        B3["Margin and risk"]
    end
    CM["Capability map<br/>what the business does"]
    E1 --> CM
    E2 --> CM
    E3 --> CM
    CM --> B1
    CM --> B2
    CM --> B3
```

That box in the middle doesn't exist yet. Building it is this chapter's job.

### The weekend: what you find when you look

Over the weekend, you and **Saurabh Kohli**, the senior engineer you're mentoring, pull the payments area apart. You find **14 microservices**. Saurabh lists them on a whiteboard, and next to each one you write, in plain words, what it does for the business.

The pattern jumps out by Saturday lunchtime. Both payment services authorise cards. Both tokenise card numbers, with **two separate token vaults**, so NexaCorp has two components in PCI DSS scope doing the same job. Both handle refunds. Both reconcile against the bank, in different ways, and they disagree by a few hundred pounds most weeks. Two teams spend time each month working out why. A separate `payment-notifications` service sends receipts, while the customer communications team pays for NotifyHub, a notifications SaaS, to send everything else.

"So the answer to the board member," Saurabh says, "is that we built the same thing twice because we organised by product and nobody owned the bit in the middle."

"That's the answer," you agree. "Now we need to say it in a way Anirudh can repeat to the board in one sentence, and Kamini can put a number on."

> **Aha!** "Why do we have two payment services?" is not a technology question. It's an **ownership** question. Two value streams, *Get covered* and *Get paid*, both need to take money, and nobody named "take money" as a single capability with a single owner. The duplication followed automatically.

## The framework in plain English

### What a capability is, and what it isn't

**In plain English:** a capability is a short name for one thing the business is able to do, such as "collect payment". It deliberately ignores which team, system or vendor does it today, so it stays true while all of those change.

**The everyday analogy:** think of a restaurant. Its capabilities include *take bookings*, *cook food*, *serve tables*, *take payment* and *buy ingredients*. Those were true when it opened with a paper diary and a cash tin, and they'll still be true when it has an app and contactless terminals. The chef might change, the booking software might change, the kitchen might be refitted. The capabilities stay the same. Where the analogy breaks: a restaurant rarely gains a new capability. NexaCorp does it every year, when a new market or regulation arrives, so the map needs an owner and a review date.

A **business capability** is **what** the business does to achieve its purpose. It deliberately leaves out:

- **how** it's done (process, technology, application);
- **who** does it (team, department, vendor);
- **where** it's done (office, country, cloud region).

That's not pedantry. Because capabilities leave those three out, they stay stable through reorganisations, re-platforming and vendor switches. That stability is exactly what lets you lay *everything else* on top of them and compare it over time.

Here's a quick test sheet for naming capabilities.

| Draft name | Problem | Better capability name |
|---|---|---|
| "Payments Service" | That's an application | **Collect payment** and **Disburse funds** |
| "Nitin's team" | That's a team | Whatever the team *does*, such as **Process card payment** |
| "Use ClaimFlow" | That's a vendor product | **Manage claim** |
| "Kubernetes" | That's technology | Not a business capability at all |
| "Improve onboarding" | That's an initiative | **Onboard merchant** |
| "Send the quote email after the rating engine returns" | That's a process step | **Generate quote** |
| "Customer" | That's a thing, not an ability | **Manage customer account** |

The naming convention most practitioners use is **verb plus noun**, or a noun phrase describing an ability: *Rate risk*, *Settle claim*, *Merchant onboarding*. Pick one style and stick to it.

> **Watch out!** The most common mistake is copying the org chart and calling it a capability map. If your L1 capabilities line up perfectly with your VPs, you've drawn the org chart in a new font. The test: would this map still be correct after a reorganisation? If not, start again.

**Worked example: naming the payhub satellites.** On Saturday morning Saurabh's first draft of the whiteboard used service names. You ran each through the three questions (how? who? where?):

| Saurabh's first label | Fails on | Capability name |
|---|---|---|
| "payhub-vault" | How: it's an application | **Tokenise card** |
| "Mohit's DD stuff" | Who: it's a team | **Manage payment mandates** and **Collect by Direct Debit** |
| "the Functions retry job" | How: it's technology | **Retry and dunning** |

The renamed list did something the service names couldn't: it put `payhub-vault` and `card-tokeniser` in the same row. Two different names, one ability.

> **Boundary check:** a capability map says *what* the business does, never *how well* or *how*. It won't tell you why a process is slow (that's the value stream) or how a system works (that's the architecture). And it's only stable at the right altitude: name something too specifically and it changes with every product tweak.

**Edge cases and exceptions:**

- **A capability exists only because of one product.** *Provision checkout and terminals* exists because NexaCorp sells card terminals. That's fine: it's still an ability. Retire it from the map if the product line closes.
- **Two departments use different words for the same ability.** Finance says "collections", Product says "payment retries". Pick one name, record the synonym in the map's glossary, and use the ID in tags so the words can't drift.
- **A regulation creates a capability overnight.** The EU AI Act made "Govern AI use" a real ability for NexaCorp. Add it as soon as someone has to do it, even before anyone does it well.

### Levels: L1, L2, L3

**In plain English:** a capability map is a tree. A few big areas at the top for the board, a handful of abilities under each for planning, and specific abilities at the bottom where you can attach real systems and teams.

**The everyday analogy:** a road atlas. The first page shows the whole country, the next pages show regions, and only the city maps show individual streets. You'd never hand a lorry driver the country page to find a warehouse, or a minister the street map to plan a motorway. Where the analogy breaks: an atlas is complete at every level. A capability map only needs L3 detail where a decision is waiting.

Capability maps are hierarchical. Three levels is enough for almost every purpose.

| Level | Purpose | Audience | NexaCorp example | How many |
|---|---|---|---|---|
| **L1** | The big areas of what the company does | Board, CEO, CFO | **Money movement** | 8 to 12 |
| **L2** | The main abilities within each area | VPs, product leaders, portfolio planning | **Collect payment** | 3 to 6 per L1 |
| **L3** | Specific abilities you can map applications and teams to | Architects, engineering managers | **Authorise card payment** | 2 to 6 per L2 |

Going to L4 or L5 is occasionally useful for one hot area, such as payments in a payments company, but it's usually a sign you're describing process. Stop at L3 by default.

Here's NexaCorp's map at L1 and L2. The full L3 version is in the templates section.

```mermaid
mindmap
  root((NexaCorp))
    Customer and partner management
      Customer onboarding and KYB
      Customer account management
      Partner management
    Insurance products and underwriting
      Product definition
      Pricing and rating
      Underwriting
    Policy administration
      Quote and bind
      Policy servicing
    Claims management
      Claims intake
      Claims assessment
      Claims settlement
    Payments acceptance
      Merchant onboarding
      Payment processing
      Payment methods
    Money movement
      Collect payment
      Disburse funds
      Settlement and reconciliation
    Risk fraud and compliance
      Fraud management
      Disputes and chargebacks
      Regulatory compliance
    Customer engagement
      Marketing and acquisition
      Customer communications
      Customer service
```

There are two more L1 areas, *Finance and corporate* and *Data and insight*, which are in the full table. They're supporting capabilities: necessary, but not where NexaCorp competes.

> **Mini-challenge:** Mohit says, "Premium collection is an insurance thing. It should sit under Policy administration, not Money movement." Is he right?

<details><summary>Answer</summary>

He's half right, and the half matters. *Bill premium*, meaning working out what a policyholder owes and when, is insurance-specific and belongs under Policy administration. *Collect payment*, meaning actually taking the money by card or Direct Debit, retrying and reconciling, is the same ability whether the money is a premium or a merchant's sale. Splitting the two is precisely what exposes the duplication: two value streams consume one *Collect payment* capability. Put both under Policy administration and you'd hide the problem again.

</details>

**Worked example: how big does the map get?** NexaCorp's full table has 10 L1 areas, 29 L2s and 81 L3s. The board sees 10. Planning uses 29. And in month 1 you only needed L3 detail for one area, payments, which is 6 L2s and 19 L3s. That's a weekend's work, not a quarter's.

> **Boundary check:** levels are about audience, not truth. A capability isn't "really" L2 or L3; it's placed where it's useful. If the board keeps asking about one L3 (say, *Tokenise card* during a PCI DSS scare), promote it into the board view for a while rather than redrawing the tree.

**Edge cases and exceptions:**

- **An L3 belongs under two L2s.** *Refund payment* could sit under Payment processing or Disburse funds. Put it in one place and link it from the other; a capability with two parents double-counts spend.
- **One hot area needs L4.** Payments in a payments company sometimes does. Go deeper there only, and label the extra level so nobody copies it everywhere.

### Core, supporting and generic: not all capabilities are equal

**In plain English:** some capabilities are the reason customers choose you, some are specific to your business but nobody chooses you for them, and some every company needs in the same form. Each kind deserves a different kind of investment.

**The everyday analogy:** a hospital. Its surgeons and their techniques are core: patients travel for them. Its patient-records process is supporting: specific to that hospital, essential, but nobody picks a hospital for its filing. Electricity, laundry and car parking are generic: every hospital needs them the same way. A hospital that hand-builds its own generators has its priorities wrong. Where the analogy breaks: a hospital's core rarely moves. In a fintech, yesterday's core (say, online card acceptance) can become generic in a few years.

Before you can make investment decisions, you need to know which capabilities make NexaCorp **different**. Borrowing the language of domain-driven design, there are three kinds:

- **Core (differentiating)**: why customers choose NexaCorp. Rating small-business risk in seconds. Paying merchants out the next morning. Combining cover and payments in one app.
- **Supporting**: necessary and specific to NexaCorp, but not a reason to choose it. Policy servicing. Claims intake.
- **Generic (commodity)**: every company needs it and nobody wins by doing it better. Sending emails and SMS. Sign-in. General ledger.

This classification drives the build vs buy decision in [Chapter 4](#ea-build-buy). It's also principle P2 from [Chapter 1](#ea-what-is): buy commodity, build differentiators.

> 🔗 **Deep dive:** The technical side of this, core, supporting and generic subdomains and how they map to bounded contexts in code, is covered in [Services · Ch 2 · Domain-Driven Design, made simple](#services-breaking-monolith/h-domain-driven-design-made-simple) and [Design Patterns · Ch 2 · Pattern: Bounded contexts and context mapping](#dp-modular-monolith-ddd/h-pattern-bounded-contexts-and-context-mapping).

A capability and a bounded context aren't the same thing, though they often line up. A capability is a *business* view: what we do. A bounded context is a *software* view: where one model and one language apply consistently. One L2 capability often maps to one or two bounded contexts. When a single bounded context spans several unrelated L2 capabilities, you've probably found a big ball of mud.

**Worked example: classifying three capabilities with two questions.**

| Capability | Would a customer choose us for it? | Is it the same everywhere? | Type |
|---|---|---|---|
| Pricing and rating | Yes: quotes in seconds for awkward small-business risks | No | Core |
| Premium billing | No, but they'd leave if it went wrong | No: NexaCorp's instalment rules | Supporting |
| Send customer notification | No | Yes | Generic |

The type then sets the investment style: core gets the best engineers and new features, supporting gets reliability at low cost, generic gets bought.

> **Boundary check:** the classification is a business judgement, made with Product and Sales, not a technical one. It's also not a ranking of importance: generic *Sign-in* can still take NexaCorp offline. It tells you how to invest, not how much to care.

**Edge cases and exceptions:**

- **A supporting capability becomes a competitor's weapon.** If a rival starts winning deals on "no failed premium collections", *Collect payment* edges towards core. Re-classify at the annual review, with the evidence.
- **Every VP thinks their area is core.** Ask for the customer evidence: a deal won or lost because of it. The deeper test is in [Chapter 4 · Core vs context](#ea-build-buy/h-core-vs-context-you-cook-the-food-you-rent-the-electricity).

### Value streams: how the blocks line up for a customer

**In plain English:** a value stream is the customer's journey from "I want something" to "I've got it", split into a few big stages. It shows which capabilities have to work together, in which order, for one kind of customer to get one outcome.

**The everyday analogy:** a passenger's journey through an airport: check in, drop bags, security, board, fly. Every airline's passengers pass through the *same* security lanes. Security is one capability serving many journeys, and if each airline ran its own lanes the terminal would be twice as big for no benefit. Where the analogy breaks: an airport has one operator who owns security on everyone's behalf. Until month 1, nobody at NexaCorp owned "take money" on everyone's behalf, which is the whole problem.

A capability map is a parts list. It doesn't tell you what the customer experiences. For that you need **value streams**.

A **value stream** is the end-to-end set of stages that deliver a specific outcome to a specific stakeholder. It has:

- a **trigger**: who starts it and why;
- a series of **stages**, each producing something of value;
- a **value proposition** at the end: what the stakeholder actually gets.

TOGAF's business architecture guidance and the Business Architecture Guild both use value streams this way. They aren't processes: they don't list every step or decision, and they aren't drawn as swim lanes. They're the *customer's* view of the journey.

NexaCorp has five value streams:

| Value stream | Stakeholder | Trigger | Value proposition |
|---|---|---|---|
| **Get covered** | Small-business owner | "I need insurance for my shop." | Insured in under 10 minutes, paying monthly. |
| **Get paid** | Merchant | "I want to take card payments." | Taking payments today, paid out next morning. |
| **Make a claim** | Policyholder | "My shop flooded." | A fair decision fast, and the money paid. |
| **Stay covered** | Policyholder | Renewal date approaches or the business changes | Cover that keeps up with the business without paperwork. |
| **Sell through partners** | Broker, accountant or embedded partner | "My clients need cover and payments." | Sell NexaCorp products inside their own tools and earn commission. |

Here is *Get paid* drawn out, with the capabilities each stage needs underneath it.

```mermaid
flowchart LR
    subgraph vs["Value stream · Get paid"]
        S1["1 · Apply"] --> S2["2 · Verify<br/>business"]
        S2 --> S3["3 · Set up<br/>checkout"]
        S3 --> S4["4 · Accept<br/>payments"]
        S4 --> S5["5 · Receive<br/>payout"]
        S5 --> S6["6 · Resolve<br/>disputes"]
    end
    subgraph caps["Capabilities used"]
        C1["Merchant onboarding"]
        C2["Business verification<br/>and sanctions"]
        C3["Payment methods"]
        C4["Payment processing<br/>and fraud scoring"]
        C5["Disburse funds and<br/>reconciliation"]
        C6["Disputes and<br/>chargebacks"]
    end
    S1 -.-> C1
    S2 -.-> C2
    S3 -.-> C3
    S4 -.-> C4
    S5 -.-> C5
    S6 -.-> C6
```

And here's the moment it clicks for the meeting room. *Get covered* has a stage called **Bind and pay**, where the business owner pays the first premium. That stage needs **Collect payment** and **Process card payment**: the very same capabilities that *Get paid* needs in stage 4. Two value streams, one set of capabilities. Two teams, each owning a value stream, each built their own copy of the shared capability because the capability had no owner.

> **Aha!** Value streams run *across* capabilities, and capabilities are *shared between* value streams. Duplication is most likely exactly where one capability serves two value streams owned by two different leaders. Look there first.

#### Measuring a value stream

Each stage can carry simple measures. The two that matter most are borrowed from value stream mapping in lean:

- **Lead time**: how long the stage takes, from the customer's point of view, including waiting.
- **Percent complete and accurate (%C&A)**: how often the stage hands over work that the next stage can use without fixing, chasing or redoing.

For *Get paid*, your first rough numbers from the support and product teams show stage 2, *Verify business*, taking a median of **3.5 days**, with a %C&A of **62%**: more than a third of applications bounce back for more documents. That's a far bigger drag on merchant acquisition than anything in the payments code. The capability map tells you which capability to invest in: **Business verification and sanctions**.

> **Mini-challenge:** stage %C&A multiplies along the stream. Using the *Get paid* figures in Template 3, roughly what share of merchants get from *Apply* to *Receive payout* with no rework at any stage? And what if automated KYB lifted stage 2 to 90%?

<details><summary>Answer</summary>

Multiply stages 1 to 5: 0.88 × 0.62 × 0.91 × 0.992 × 0.97 ≈ 0.48, so about half the merchants hit at least one bounce on the way (stage 6, disputes, isn't on every merchant's path). With stage 2 at 90%: 0.88 × 0.90 × 0.91 × 0.992 × 0.97 ≈ 0.69. One stage's fix moves the whole stream by about 20 points, which is why the chapter calls *Verify business* the biggest constraint. Treat it as a rough guide: it assumes bounces at each stage are independent.

</details>

> **Boundary check:** a value stream is not a process map. It won't show decision points, hand-offs inside a stage or system calls, and it shouldn't. If people start adding swim lanes, they've moved to process design, which belongs to the teams that own each stage.

**Edge cases and exceptions:**

- **Two value streams look like one.** *Get covered* and *Stay covered* share many capabilities, but they have different triggers and different owners, so keep them apart. Merge only if trigger, stakeholder and value proposition all match.
- **An internal value stream.** Finance's month-end close is a real value stream with an internal stakeholder. Map it if decisions depend on it, but don't let internal streams crowd out the five customer ones on the board's page.

### Mapping capabilities to applications

**In plain English:** for each specific capability, write down which systems do it today. Wherever two systems do the same job, you've found something to ask about.

**The everyday analogy:** a hospital's equipment register. List every scanner by what it does and which ward bought it, and you may find that two wards on the same corridor each bought an expensive ultrasound machine that sits idle half the week. Nobody planned it; each ward solved its own problem. Where the analogy breaks: two machines can at least be shared tomorrow. Two payment services with two token vaults can't; merging them is a migration, not a calendar change.

Now lay the applications on top. For each L3 capability, list the applications, services or SaaS products that support it. Saurabh's whiteboard becomes this table for the payments area. It's the most important artefact you'll produce this month.

| Microservice | Owning team | What it does in plain words | L3 capability |
|---|---|---|---|
| `commerce-payments` | Checkout and acceptance (Commerce) | Authorises card payments at checkout | Authorise card payment |
| `payhub` | Premium billing and collections | Authorises premium card payments, runs Direct Debit | Authorise card payment, Collect by Direct Debit |
| `card-tokeniser` | Checkout and acceptance | Swaps card numbers for tokens | Tokenise card |
| `payhub-vault` | Premium billing and collections | Swaps card numbers for tokens, separately | Tokenise card |
| `refund-svc` | Checkout and acceptance | Refunds merchant payments | Refund payment |
| `payhub-refunds` | Premium billing and collections | Refunds premiums after cancellation | Refund payment |
| `dd-mandates` | Premium billing and collections | Manages Direct Debit mandates | Manage payment mandates |
| `dunning-worker` | Premium billing and collections | Retries failed premium payments | Retry and dunning |
| `payout-scheduler` | Payouts | Schedules merchant payouts | Pay out merchant |
| `payout-api` | Payouts | Exposes payout status to merchants | Pay out merchant |
| `recon-batch` | Finance integrations | Matches bank statements to payments | Reconcile payments |
| `ledger-poster` | Finance integrations | Posts payments to LedgerOne | Post to ledger |
| `disputes-svc` | Disputes and chargebacks | Handles card-scheme chargebacks | Manage chargeback |
| `payment-notifications` | Checkout and acceptance | Sends payment receipts by email | Send customer notification |

Count the duplicates:

- **Authorise card payment**: 2 implementations.
- **Tokenise card**: 2 implementations, and *both* in PCI DSS scope.
- **Refund payment**: 2 implementations.
- **Reconcile payments**: effectively 2, because `payhub` does its own reconciliation internally.
- **Send customer notification**: `payment-notifications` duplicates NotifyHub, which the rest of the company already pays for.

```mermaid
flowchart LR
    subgraph apps["Applications"]
        A1["commerce-payments"]
        A2["payhub"]
        A3["card-tokeniser"]
        A4["payhub-vault"]
        A5["refund-svc"]
        A6["payhub-refunds"]
        A7["payment-notifications"]
        A8["NotifyHub SaaS"]
    end
    subgraph l3["L3 capabilities"]
        K1["Authorise card payment"]
        K2["Tokenise card"]
        K3["Refund payment"]
        K4["Send customer notification"]
    end
    A1 --> K1
    A2 --> K1
    A3 --> K2
    A4 --> K2
    A5 --> K3
    A6 --> K3
    A7 --> K4
    A8 --> K4
```

Any capability with two arrows coming in deserves a question. Not every duplicate is wrong; sometimes two implementations are justified by very different requirements. But every duplicate should be *deliberate*, recorded in an ADR, not discovered by a board member.

> 🔗 **Deep dive:** When services share capabilities this tangled, you may be looking at a distributed monolith rather than true microservices. How to diagnose one, and when to merge services back together, is covered in [Services · Ch 2 · The distributed monolith: the worst of both worlds](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds) and [Services · Principal interview · Q41 · diagnosing a distributed monolith](#services-interview-principal/h-q41-how-do-you-diagnose-a-distributed-monolith-and-when-would-you-merge-microservices-back-together).

**Worked example: following one duplicate to its cost.** Take *Tokenise card*. The table says two applications. Following the trail from there:

1. Two vaults means two key-management set-ups, two sets of access reviews and two sets of PCI DSS evidence each year.
2. Template 2 puts its spend at £12K a month, illustrative, with tech health 🔴 2.
3. Every card-collecting change must decide *which* vault, which is the extraneous cognitive load you'll meet in Team Topologies below.

One row of a table turned into a cost, a compliance burden and a team-design argument. That's why it's the most important artefact of the month.

> **Boundary check:** mapping shows *that* two applications support a capability, not whether the duplication is wrong. Two implementations can be right when requirements really differ (say, a regulated region with its own data residency rule). The map raises the question; an ADR answers it.

**Edge cases and exceptions:**

- **One application supports many capabilities.** LedgerOne supports a dozen. Map it to each, but don't count it as "duplicating" a capability it touches only lightly. Mark the main capability, and note the rest.
- **A SaaS product spans capabilities you'd rather separate.** NotifyHub covers notifications and some marketing. Map it to both, and watch it in Chapter 4's lock-in terms.
- **A shared library, not a service.** Two services using the same tokenisation library are one implementation with two deployments. Map by ownership of the logic, not by count of processes.

### Heatmaps: colouring the map

**In plain English:** take the capability map and colour each box by one thing you care about, such as how many systems do it, how healthy they are or what it costs. The colours turn a long technical list into a picture an executive can read at a glance.

**The everyday analogy:** a traffic map on a sat-nav. You don't need to read the speed of every car; you see red roads and green roads and choose your route. Where the analogy breaks: traffic data is measured by sensors. Most heatmap scores are judgements by people, and people disagree, which is why the scoring method has to be agreed first.

A **heatmap** is the capability map coloured by one measure at a time. It's the single most persuasive picture in enterprise architecture, because an executive can read it in ten seconds. You'll build four for NexaCorp.

| Heatmap | Question it answers | How to score each capability | Data source |
|---|---|---|---|
| **Redundancy** | Where are we paying twice? | Number of applications supporting the same L3: 1 is green, 2 is amber, 3 or more is red | The application-to-capability mapping |
| **Technical health** | Where is the tech rotting? | Team-assessed score on maintainability, security findings, incident rate and end-of-life components | Team survey, Defender for Cloud, incident data |
| **Investment gap** | Where does strategy need more than we're giving? | Strategic importance minus current investment | Strategy, portfolio budget |
| **Spend** | Where does the money go? | Monthly cloud and SaaS spend by capability | Azure tags in Cost Management, SaaS invoices |

Here's the first combined view for a handful of capabilities. The money figures are illustrative.

| L2 capability | Type | Redundancy | Tech health | Strategic importance | Monthly run cost, illustrative | Verdict |
|---|---|---|---|---|---|---|
| Pricing and rating | Core | 🟢 1 app | 🟢 Good | 🔴 Very high | £22K | **Invest**: it's our edge |
| Payment processing | Core | 🔴 2 apps, 2 PCI scopes | 🟠 Mixed | 🔴 Very high | £61K | **Consolidate**, then invest |
| Collect payment | Supporting | 🔴 2 apps | 🟠 Mixed | 🟠 High | £34K | **Consolidate** |
| Merchant onboarding | Core | 🟢 1 app | 🔴 Poor, manual checks | 🔴 Very high | £14K | **Invest urgently** |
| Disburse funds | Core | 🟢 1 app | 🟢 Good | 🔴 Very high | £19K | **Protect** |
| Claims intake | Supporting | 🟠 ClaimFlow plus a custom form | 🟠 Mixed | 🟠 High | £11K | **Simplify** |
| Customer communications | Generic | 🔴 NotifyHub plus 3 in-house senders | 🔴 Poor | 🟢 Low | £9K | **Retire in-house**, use NotifyHub |
| General ledger | Generic | 🟢 LedgerOne | 🔴 Poor, end of life | 🟠 Medium | £27K | **Replace with a product**, over time |

Read the last column aloud and you have a strategy. That's the point of heatmaps: they turn hundreds of technical facts into a handful of business decisions.

Here's the same information as a quadrant: how much a capability differentiates NexaCorp, against how healthy it currently is.

```mermaid
quadrantChart
    title NexaCorp capabilities by differentiation and health
    x-axis Low differentiation --> High differentiation
    y-axis Poor health --> Good health
    quadrant-1 Protect and extend
    quadrant-2 Keep lean or buy
    quadrant-3 Replace with commodity
    quadrant-4 Invest urgently
    Pricing and rating: [0.9, 0.75]
    Quote and bind: [0.8, 0.68]
    Disburse funds: [0.72, 0.7]
    Payment processing: [0.78, 0.3]
    Merchant onboarding: [0.74, 0.18]
    Collect payment: [0.55, 0.32]
    Claims intake: [0.45, 0.42]
    General ledger: [0.18, 0.2]
    Customer communications: [0.12, 0.25]
    Sign-in and identity: [0.2, 0.55]
```

The bottom-right quadrant is where NexaCorp's money should go next: **Payment processing** and **Merchant onboarding** are core and unhealthy. The bottom-left is where it should *stop* spending engineering time: buy or consolidate onto a product.

> **Watch out!** Heatmaps are opinions with colours. Every score needs a written method and an owner, or the first VP who dislikes a red square will, rightly, ask "says who?". Agree the scoring rules with the VPs *before* you colour anything in.

**Worked example: scoring *Payment processing* in public.** You score it with Nitin and Mohit in the room, against the agreed method:

| Measure | Method | Evidence | Score |
|---|---|---|---|
| Redundancy | Count of applications per L3 | Authorise card payment and Tokenise card each have 2 | 🔴 |
| Tech health | Team survey plus security findings plus incidents | Authorise card payment 🟠 3, Tokenise card 🔴 2 | 🟠 |
| Strategic importance | Board strategy | On the EU growth path | 🔴 Very high |

Nobody argued with the colours, because each came from a rule they'd agreed the week before.

> **Boundary check:** a heatmap compresses detail, and compression hides things. An amber L2 can contain one green and one red L3. Before any money moves, drill to L3 and look at the actual applications.

**Edge cases and exceptions:**

- **Colour alone excludes readers.** Some people can't tell red from green. Always add a label or symbol (as the tables here do with "2 apps" or "Poor").
- **Stale scores.** A tech-health score from last year is worse than none, because it looks authoritative. Put the date of the last assessment on every heatmap.
- **Mixed-unit composites.** Averaging cost, health and redundancy into one "overall" colour hides the reason behind it. One measure per heatmap, as the chapter says.

#### The spend heatmap, and why tagging comes first

Kamini's question was about money, so the spend heatmap matters most to her. Here's the problem: in month 1, you can't build it, because about a third of NexaCorp's Azure resources have no meaningful tags. You and Ankita spend two weeks tagging resource groups by `capability` and `cost-centre` (the Azure section shows how), and the first rough split of the £400K looks like this.

```mermaid
pie title Azure spend by value stream after first tagging pass, illustrative
    "Get paid" : 136
    "Get covered" : 72
    "Make a claim" : 32
    "Shared platform" : 56
    "Data and analytics" : 44
    "Still untagged" : 60
```

The figures are in £K a month and illustrative. Two things stand out. *Get paid* is a third of the bill, and the payments duplication sits inside it. And £60K is still untagged, which is the target for month 2. [Chapter 6](#ea-finops) turns this into proper unit economics, such as cost per policy and cost per payment.

> 🔗 **Deep dive:** Cost per unit of business, such as cost per order, is worked through in [Services · Principal interview · Q56 · cost per order and the FinOps operating model](#services-interview-principal/h-q56-what-s-swiftbite-s-cost-per-order-and-how-would-you-set-up-a-finops-operating-model).

### Capability-based planning and investment decisions

**In plain English:** instead of asking teams "what projects do you want?", ask "which abilities does the strategy need to be better, and how far short are we?" Then fund closing those gaps.

**The everyday analogy:** budgeting for a house. The family wants a new kitchen, a garden office and a home cinema. The surveyor says the roof leaks. Capability-based planning is fixing the roof first because the goal ("a dry house we can sell in two years") depends on it, even though nobody asked for a roof. Where the analogy breaks: a house has one budget holder. A company has several VPs, each with a kitchen they want, so the gaps must be agreed in the open.

**Capability-based planning** means deciding where to invest by asking which capabilities need to improve to meet the strategy, rather than by asking which projects teams want to do. TOGAF describes it, and most mature portfolio teams use some version of it.

The idea is simple:

1. **Start from strategy.** NexaCorp's board strategy for the next two years has three goals: double merchants in the EU, cut claims handling time in half, and grow gross margin by reducing cost to serve.
2. **Ask which capabilities each goal depends on.** Doubling EU merchants depends on *Merchant onboarding*, *Business verification and sanctions* and *Payment methods* (open banking matters more in some EU markets).
3. **Compare required maturity with current maturity.** The gap is the investment need.
4. **Fund the gaps, not the projects.** Teams propose initiatives *against* a capability gap.

| Strategic goal | Capability that must improve | Current maturity, 1 to 5 | Target maturity | Gap | Investment idea |
|---|---|---|---|---|---|
| Double EU merchants | Merchant onboarding | 2 | 4 | 2 | Automated business verification, fewer manual checks |
| Double EU merchants | Payment methods | 2 | 4 | 2 | Open banking pay-by-bank in one place, not two |
| Halve claims handling time | Claims assessment | 2 | 4 | 2 | Automated triage, better use of ClaimFlow |
| Grow gross margin | Payment processing | 2 | 4 | 2 | Consolidate onto one payments platform |
| Grow gross margin | Customer communications | 1 | 3 | 2 | Retire in-house senders, use NotifyHub |

Look at the row for **Payment methods**. With two payment services, adding open banking means building it **twice**. Consolidation is now not just a cost saving. It's on the critical path to the EU growth goal. That's the sentence that gets a board's attention.

**Worked example: five gaps, one budget.** All five rows above have a gap of 2, so the gap alone can't rank them. You add two columns with the VPs (illustrative):

| Capability | Gap | Goals it serves | Rough effort | Rank |
|---|---|---|---|---|
| Payment processing | 2 | EU growth *and* margin | Large | 1 |
| Merchant onboarding | 2 | EU growth | Medium | 2 |
| Payment methods | 2 | EU growth, but blocked until consolidation | Medium | 3 |
| Customer communications | 2 | Margin | Small | 4, but quick |
| Claims assessment | 2 | Claims time | Medium | 5, this year |

Two things decided the order: *Payment processing* serves two goals and unblocks *Payment methods*, and *Customer communications* is small enough to do in parallel. A dependency, not a vote, ranked the top three.

> **Boundary check:** maturity scores of 1 to 5 are rough, team-assessed judgements. They're good for spotting gaps and terrible for precise comparison: a "2" in Claims and a "2" in Payments aren't the same distance from a "4". Use them to start the conversation, then cost the options properly.

Here's how a capability-based investment decision now flows in quarterly planning.

```mermaid
sequenceDiagram
    participant CEO as Anirudh CEO
    participant CFO as Kamini CFO
    participant EA as You
    participant VPC as Nitin VP Commerce
    participant VPP as Gayatri VP Product
    CEO->>EA: Which capabilities block the EU merchant goal?
    EA->>VPP: Validate the gaps against product discovery
    VPP-->>EA: Onboarding and payment methods confirmed
    EA->>VPC: Cost and options for one payments platform
    VPC-->>EA: Three options with effort ranges
    EA->>CFO: Spend heatmap plus options in pounds
    CFO-->>EA: Show savings only when the old service is switched off
    EA->>CEO: One page with recommendation and trade-offs
    CEO->>VPC: Stop building payment features twice from today
    CEO->>CFO: Form Payments core from existing engineers, no new budget yet
    CFO-->>EA: Bring a costed consolidation case with a payback period
```

Notice who doesn't appear: nobody asks which programming language either service uses. Those questions matter, and they'll be answered in an RFC and an ADR in [Chapter 3](#ea-adr-rfc). But they're not the board's questions. Notice too what Kamini *doesn't* do: release a big budget on the strength of a heatmap. The full consolidation needs a costed business case, and getting that through her is a story of its own in [Chapter 9](#ea-exec-communication).

#### Answering the CEO in his language

By Monday, Anirudh has his answer. It's one paragraph, written for him to repeat word for word:

> *"We have two payment services because two of our teams, one serving insurance customers and one serving our payments products, both needed to take money from customers, and we never made one team responsible for taking money. It costs us roughly twice to run and secure, it doubles our card-security audit scope, and it means every new way to pay, like open banking for the EU, gets built twice. From today we stop building payment features twice, and we're forming one team to own taking money. Bringing the two services together is on the critical path to doubling EU merchants, so we'll bring you a costed plan to do it. Finance will report savings only once the old service is switched off."*

Notice what it has: the **cause** (no owner for a capability), the **impact** in money, risk and speed, the **link to strategy**, the **plan** and the **honesty** about savings. Notice what it lacks: AKS, gRPC, Cosmos DB, microservices. [Chapter 9](#ea-exec-communication) is all about writing like this.

> **Try this Monday:** Take one question an executive asked about technology last month. Rewrite your answer without a single technology name. If you can't, you don't yet have a capability map for that area.

#### Application disposition: what happens to each application

Once each capability has a verdict, every application supporting it gets one too. A common, simple scheme is **TIME**: Tolerate, Invest, Migrate, Eliminate. Here's how applications move through it.

```mermaid
stateDiagram-v2
    [*] --> Assessed
    Assessed --> Invest: core capability and healthy
    Assessed --> Tolerate: works and low value to change
    Assessed --> Migrate: right capability, wrong platform
    Assessed --> Eliminate: duplicate or commodity
    Tolerate --> Migrate: platform reaches end of life
    Invest --> Tolerate: capability becomes commodity
    Migrate --> Invest: migration complete
    Eliminate --> Retired: consumers moved and data archived
    Retired --> [*]
```

For payments: the surviving payment service goes to **Invest**, the other to **Migrate** then **Eliminate**, `payment-notifications` goes straight to **Eliminate** (NotifyHub takes over), and LedgerOne stays at **Tolerate** until the finance replacement in year 2.

### Conway's law: your systems copy your org chart

**In plain English:** teams build systems that mirror how the teams talk to each other. If two groups rarely talk, their systems won't either, and they'll often build the same thing twice.

**The everyday analogy:** two road crews building a bridge from opposite banks, with no radio between them. Each crew builds a perfectly good half. They meet in the middle a metre apart. The bridge reflects the missing radio, not the crews' skill. Where the analogy breaks: on a bridge, the gap is obvious on day one. In software it can hide for years, until a board member asks why there are two payment services.

In 1968, Melvin Conway observed that organisations which design systems end up producing designs that copy their own communication structures. It's now known as **Conway's law**, and NexaCorp is a textbook case.

- The Commerce organisation under Nitin needed to take card payments. It built a payment service.
- The insurance engineering group, where Mohit's team sits, needed to take premiums. It built a payment service.
- The two groups had different leaders, different planning cycles and no shared forum. They didn't talk much. So the systems didn't either.

Nobody decided to have two payment services. The org chart decided.

```mermaid
flowchart TB
    subgraph org["Org structure, month 1"]
        O1["Commerce org<br/>Nitin"]
        O2["Insurance engineering<br/>includes Mohit's team"]
        O3["Finance integrations"]
    end
    subgraph sys["System structure, month 1"]
        S1["commerce-payments<br/>own vault, own refunds"]
        S2["payhub<br/>own vault, own refunds"]
        S3["Reconciliation batch<br/>reconciles both, badly"]
    end
    O1 ==> S1
    O2 ==> S2
    O3 ==> S3
    S1 -. "no shared contract" .- S2
```

The **inverse Conway manoeuvre**, a phrase popularised by Thoughtworks and developed in *Team Topologies*, flips this around: if Conway's law is going to happen anyway, **design the team structure you want, and let the architecture follow**. Want one payments platform? Create one team that owns it, with a clear interface to the teams that use it. Leave the two existing teams as they are and the two services will grow back, however many consolidation projects you run.

> 🔗 **Deep dive:** Conway's law applied to service boundaries, with a worked example, is in [Services · Ch 2 · Conway's Law: your architecture will copy your org chart](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart). How a team actually finds the seams in a domain is in [Services · Ch 2 · Event storming: how SwiftBite found its seams](#services-breaking-monolith/h-event-storming-how-swiftbite-found-its-seams).

> **Ivory tower alert:** The inverse Conway manoeuvre is a powerful idea, and enterprise architects love it a little too much. You don't own the org chart. Sushant and the VPs do. Your job is to show them the link between team design and system design, with evidence, and recommend. Redrawing teams from an architecture slide without the people who lead them is how you lose every ally you've made.

**Worked example: tracing the reconciliation mess.** Why does `recon-batch` "reconcile both, badly", while `payhub` also reconciles internally?

1. Finance integrations sits in a different group from either payment team and talks to them only through tickets.
2. When `payhub` launched, its team needed reconciliation in days, not a ticket queue, so they built their own.
3. `recon-batch` then had to tolerate two formats it never agreed with anyone.

Three steps, all about communication paths, none about technology. The fix isn't a better batch job. It's one owner for *Reconcile payments*, and a contract between that owner and Payments core.

> **Boundary check:** Conway's law describes *communication*, not boxes on the org chart. Two teams in different departments who meet weekly can build well-integrated systems; two teams in the same department who never talk won't. And it's a strong tendency, not physics: deliberate contracts and shared forums can push against it.

**Edge cases and exceptions:**

- **Vendors are teams too.** NotifyHub's product team is part of your communication structure. The thin `notify-adapter` in Chapter 4 is a Conway's-law decision: one NexaCorp team talks to the vendor so twenty don't.
- **Remote and multi-time-zone teams.** Communication cost rises with distance in time zones, so systems split along time zones unless you design the interfaces on purpose.

> **Mini-challenge:** Sushant proposes leaving both payment teams as they are and running a "consolidation project" with a shared Jira board. Using Conway's law, predict what happens within a year.

<details><summary>Answer</summary>

The project merges some code, and then the two teams, still with separate leaders, plans and on-call rotas, start adding features to "their" side again. Within a year there are two payment code paths behind one name. Without one owning team for the shared capability, the old communication structure regrows the old architecture. That's why the proposal forms Payments core instead.

</details>

### Team Topologies in one page

**In plain English:** design teams around the flow of work to customers, give them platforms and specialists that reduce what each team must know, and never give a team more than it can hold in its head.

**The everyday analogy:** a hospital again, seen as teams. Ward teams look after patients end to end (stream-aligned). The pathology lab does specialist tests that wards send samples to (complicated-subsystem). Facilities keep power, beds and IT running for everyone (platform). A visiting specialist nurse teaches a ward a new procedure, then moves on (enabling). Where the analogy breaks: hospital roles are fixed by profession. Software teams can change type, and a collaboration between two teams is meant to end.

*Team Topologies*, by Matthew Skelton and Manuel Pais (2019), gives a simple, shared vocabulary for designing teams around the flow of change. It has three big ideas.

#### Four team types

| Team type | What it does | NexaCorp examples |
|---|---|---|
| **Stream-aligned** | Aligned to a single flow of work, usually a value stream, product or user journey. Owns it end to end and delivers directly to customers. Most teams should be this type. | Quote and bind; Merchant onboarding; Claims intake; Premium billing and collections; Checkout and acceptance |
| **Platform** | Provides internal services that reduce the load on stream-aligned teams, consumed as a product with good self-service | Cloud platform, which is Ankita's team; Data platform, under Tanuja |
| **Enabling** | Specialists who help stream-aligned teams learn a new capability, then step back. Temporary by design, per engagement. | Architecture and engineering enablement, which is you; Security engineering |
| **Complicated-subsystem** | Owns a part that needs deep specialist knowledge, such as maths or a hard protocol, so stream-aligned teams don't need it | Pricing and risk models, which is actuarial rating; Fraud and risk scoring |

#### Three interaction modes

| Mode | What it means | Good for | Bad if it lasts too long |
|---|---|---|---|
| **Collaboration** | Two teams work closely together for a defined period | Discovering a new boundary or building something new together | High cognitive load, blurred ownership |
| **X-as-a-Service** | One team consumes what another provides, through a clear interface, with minimal collaboration | Mature, well-understood services such as the paved road | Slow to change if the interface is wrong |
| **Facilitating** | One team helps another learn or remove an obstacle | Enabling teams coaching stream-aligned teams | Creates dependency if the enabling team never leaves |

The interaction modes are meant to **change over time**. Collaboration is expensive and should usually end in X-as-a-Service once the boundary is understood.

#### Cognitive load

The third idea is the one that changes minds: **a team can only own as much as it can hold in its head**. *Team Topologies* borrows three types of cognitive load from psychology:

- **Intrinsic**: the inherent difficulty of the job, such as understanding card scheme rules.
- **Extraneous**: the distracting stuff that isn't the job, such as wrestling with a deployment pipeline or working out which of two token vaults to use.
- **Germane**: the valuable learning about the domain itself, such as how merchants actually use payouts.

The goal is to **minimise extraneous load** (that's what the platform and paved road are for) so teams have room for germane load. Mohit's team today owns premium billing logic *and* card authorisation *and* a token vault *and* Direct Debit mandates *and* dunning *and* reconciliation. That's too much intrinsic load for one team of seven, which is one reason their incident rate is high.

> **Aha!** Cognitive load is the most persuasive argument for team design you'll ever make, because engineering managers *feel* it. "Your team owns too much to be good at any of it" lands far better than "this violates the capability model".

**Worked example: Mohit's team, before and after.**

| Owned by Premium billing | Before | After Payments core forms |
|---|---|---|
| Premium billing logic | Yes | Yes |
| Card authorisation | Yes | No: Payments core |
| Token vault and PCI DSS evidence | Yes | No: Payments core |
| Direct Debit mandates | Yes | No: Payments core |
| Dunning | Yes | No: Payments core |
| Reconciliation | Yes, internally | No: Finance integrations |
| **Things to hold in your head** | **6** | **1, done well** |

Each removed row is intrinsic load handed to a team built for it, plus the extraneous "which vault?" question gone entirely. That's what the journey chart later in this chapter shows as "ship premium features without card plumbing".

> **Boundary check:** Team Topologies gives you vocabulary and heuristics, not an org design. It won't tell you who reports to whom, how to handle performance or pay, or how big a team should be in your context. Those stay with Sushant and the VPs.

**Edge cases and exceptions:**

- **A team fits two types.** Payments core could be platform or complicated-subsystem. Choose the label that describes the *interaction* you want, then move on.
- **An enabling team that never leaves.** If architecture enablement is still "facilitating" Payments core after two quarters, it has become a dependency. Put an end date on every facilitating engagement.
- **A cognitive-load measure.** There's no precise one. Ask teams to list what they own and rate how confident they are changing each part; a long list of low-confidence items is your signal.

### Aligning NexaCorp's 22 teams to value streams

Here's the team map at the end of month 1, simplified. There are 16 stream-aligned teams, 2 platform teams, 2 enabling teams and 2 complicated-subsystem teams. The key proposal is a new **Payments core** team that owns *Payment processing* and *Collect payment* once, and offers them to both value streams as a service.

```mermaid
flowchart LR
    subgraph sa["Stream-aligned teams"]
        T1["Quote and bind"]
        T2["Premium billing<br/>and collections"]
        T3["Merchant onboarding"]
        T4["Checkout and<br/>acceptance"]
        T5["Claims intake<br/>and settlement"]
    end
    subgraph cs["Complicated-subsystem"]
        T6["Pricing and<br/>risk models"]
        T7["Payments core<br/>proposed"]
    end
    subgraph pl["Platform"]
        T8["Cloud platform"]
        T9["Data platform"]
    end
    subgraph en["Enabling"]
        T10["Architecture<br/>enablement"]
        T11["Security<br/>engineering"]
    end
    T7 -->|"X-as-a-Service"| T2
    T7 -->|"X-as-a-Service"| T4
    T6 -->|"X-as-a-Service"| T1
    T8 -->|"X-as-a-Service"| sa
    T10 -. "facilitating" .-> T7
    T11 -. "facilitating" .-> T4
    T2 <-->|"collaboration for 2 quarters"| T7
```

A few deliberate choices in this picture:

- **Payments core is drawn as a complicated-subsystem team.** Card processing, scheme rules and PCI DSS scope need deep specialist knowledge. You could also argue it's a platform team. What matters more than the label is the interaction: X-as-a-Service, with a well-documented API, so the stream-aligned teams don't need to understand acquirer integrations.
- **Premium billing and Payments core collaborate for two quarters.** They're moving premium collection onto the shared capability, and that needs close work. The collaboration has an end date. After that it becomes X-as-a-Service.
- **Architecture enablement facilitates, then leaves.** Your team helps Payments core set up its interface, ADRs and fitness functions, then steps back.
- **The PCI DSS scope shrinks.** One token vault, owned by one team, is a much smaller audit surface. *Team Topologies* calls regulatory compliance a **fracture plane**: a natural place to split, or here combine, responsibilities. Jagdish is suddenly your strongest supporter.

The full 22-team topology map is in the templates section.

> 🔗 **Deep dive:** What a platform team owns and how golden paths keep cognitive load down is in [Services · Principal interview · Q50 · platform team and golden paths](#services-interview-principal/h-q50-how-would-you-set-up-a-platform-team-and-golden-paths-for-40-engineers). The boundaries between Payments core and its consumers are bounded contexts with a context map; see [Design Patterns · Ch 2 · Pattern: Bounded contexts and context mapping](#dp-modular-monolith-ddd/h-pattern-bounded-contexts-and-context-mapping), and for who may read whose data, [Services · Ch 3 · Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door).

#### How the technical side carries this through

At the enterprise level, the decision is: *one capability, one owning team, one interface*. The implementation is not your job, but you should know its shape so you can ask good questions:

- Which codebase becomes the base is settled by an RFC and ADRs in [Chapter 3](#ea-adr-rfc). NexaCorp ends up consolidating onto `commerce-payments`, with Azure SQL as the system of record, and `payhub`'s callers migrate across.
- The surviving payment service and the one being retired sit behind an **anti-corruption layer** while consumers move across, so neither model leaks into the other.
- `payhub`'s premium collection moves in slices with a **strangler fig**: new policies first, then renewals, then the back book.
- Payments core publishes events such as `PaymentCaptured` and `PaymentRefunded` with versioned schemas that other teams depend on.

> 🔗 **Deep dive:** The migration patterns are in [Design Patterns · Ch 6 · Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig) and [Design Patterns · Ch 6 · Pattern: Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer). Governing event schemas across many teams is in [Messaging · Principal interview · Q45 · governing schema evolution across forty teams](#messaging-interview-principal/h-q45-forty-teams-publish-events-how-do-you-govern-schema-evolution-so-nobody-breaks-anybody-at-2-am).

Here is how the change felt from Mohit's team's side over the following quarter, from the retrospective notes.

```mermaid
journey
    title Premium billing team through the payments consolidation
    section Month 1
      Hear the board question about two services: 2: Mohit, Team
      Feel blamed for building the second one: 1: Team
    section Month 2
      See the capability map show nobody owned payments: 4: Mohit
      Agree the team owns too much: 4: Team
    section Months 3 to 4
      Collaborate with Payments core on migration: 3: Team, Payments core
      Hand over the token vault and PCI scope: 5: Team
    section Month 5
      Ship premium features without card plumbing: 5: Team
```

The low point is month 1, when the conversation is about *who* built the wrong thing. It turns in month 2, when the capability map makes it about *what nobody owned*. That shift from blame to structure is one of the most valuable things a capability map does.

> **War story:** On the Friday of the meeting, Nitin and Mohit both left convinced the other team's service should be retired. By the following Wednesday, after one hour in front of the application-to-capability table, they were arguing about the *interface* of a shared service instead. The table didn't settle the technical question. It changed which question they were arguing about.

> **Boundary check:** the team map is a proposal for leaders to decide, not an architecture deliverable. The inverse Conway manoeuvre moves people's jobs; it needs volunteers, time and the leaders' names on it, as the war stories below show.

**Edge cases and exceptions:**

- **The shared capability has a peak season.** Payments core serves both value streams, so the renewal peak and merchant peak can collide. Give it its own capacity plan, not a share of two teams' plans.
- **One consumer gets priority.** If Checkout's requests always beat Premium billing's, the old resentment returns. Publish Payments core's backlog and its intake rule.

> **Mini-challenge:** six months after Payments core forms, Checkout and acceptance says Payments core is a bottleneck: their feature requests wait three sprints. What are the two likeliest causes, and what do you check first?

<details><summary>Answer</summary>

Either the X-as-a-Service interface is too narrow, so every new need becomes a request rather than self-service, or Payments core is still in collaboration mode with Premium billing and has no capacity left. Check the interaction modes first: if the two-quarter collaboration has overrun, end it. Then look at which requests could have been self-service with a better API or configuration, and invest there rather than in more people.

</details>

## Boundaries, trade-offs and anti-patterns

### When to use capability maps and value streams

| Trigger | Typical size or stage | Use |
|---|---|---|
| A board or CEO question about technology spend | Any size with a board | L1 and L2 map plus a spend heatmap |
| Duplicate systems discovered | Around 8 to 10 teams and up | L3 map in the affected area plus application mapping |
| Portfolio or annual planning | Around 100 engineers and up, or several business lines | Capability-based planning with maturity gaps |
| A reorganisation or new team design | Around 6 teams and up | Value streams plus Team Topologies |
| Merger, acquisition or vendor consolidation | Any size | Capability map as the neutral comparison of two estates |
| Cloud cost allocation | When the bill becomes a board topic | Capability and cost-centre tags |

### When NOT to use them, or to keep them very light

| Situation | Why it hurts | Instead |
|---|---|---|
| A start-up of one or two teams | Everyone already knows what everyone does | A one-page list of what you do and who owns it |
| Mapping the whole enterprise to L3 before using it | Months of work, out of date before it's finished | Map L1 and L2 everywhere, L3 only where a decision is needed |
| Using the map to approve individual features | Turns a planning tool into a gate | Use ADRs and team ownership for feature-level decisions |
| A team asked to "align to the map" without a reason | Feels like bureaucracy, and is | Show the specific duplication, cost or risk first |
| Heatmaps with no scoring method | Colours become political weapons | Write the method down and agree it first |

### Hard boundaries and failure modes

| Failure mode | Symptom | Fix |
|---|---|---|
| **The org chart in disguise** | L1 capabilities match the VPs one for one | Test: would it survive a reorganisation? Remove who, how and where. |
| **The process map in disguise** | Capabilities named as steps: "Send quote email" | Name abilities, not steps. Keep process in value stream stages. |
| **The 400-box map** | Every box goes to L5, nobody reads it | Stop at L3 by default. Deeper only for a hot area. |
| **The map nobody updates** | Last edited in month 1 | Tie it to something live: tags, the service catalogue, quarterly planning. |
| **Reorganising from a slide** | Teams redrawn without their leaders | Use the inverse Conway manoeuvre *with* the VPs, with evidence and a timeline. |
| **Collaboration forever** | Two teams "working closely" for a year | Every collaboration has an end date and becomes X-as-a-Service. |
| **The platform nobody chose** | A platform team builds what it thinks is good | Treat the platform as a product; measure adoption, not existence. |
| **Every duplicate is evil** | Consolidation forced where requirements really differ | Deliberate duplication is fine. Record it in an ADR. |

### How to choose

Use this rule:

> **Map L1 and L2 for the whole company, L3 only where a decision is waiting; colour the map with one measure at a time; and change team boundaries only when the capability map, the cost and the cognitive load all point the same way.**

## Templates and artefacts

### Template 1: the NexaCorp capability map, L1 to L3

Copy this as a starting point. The **Type** column is the core, supporting or generic classification, which drives build vs buy.

| L1 | L2 | L3 capabilities | Type |
|---|---|---|---|
| **1 · Customer and partner management** | 1.1 Customer onboarding and KYB | Verify identity · Verify business (KYB) · Screen sanctions and PEPs | Supporting |
| | 1.2 Customer account management | Manage profile · Manage consent and preferences · Manage user access | Generic |
| | 1.3 Partner management | Onboard partner · Manage commission · Provide embedded distribution API | Core |
| **2 · Insurance products and underwriting** | 2.1 Product definition | Configure product · Manage policy wordings · Manage regulatory product approval | Supporting |
| | 2.2 Pricing and rating | Rate risk · Calculate premium · Run pricing experiments | Core |
| | 2.3 Underwriting | Make automated underwriting decision · Refer to underwriter · Manage risk appetite rules | Core |
| **3 · Policy administration** | 3.1 Quote and bind | Generate quote · Bind and issue policy · Generate policy documents | Core |
| | 3.2 Policy servicing | Make mid-term adjustment · Cancel policy · Renew policy | Supporting |
| | 3.3 Premium billing | Calculate instalments · Issue premium schedule · Manage arrears | Supporting |
| **4 · Claims management** | 4.1 Claims intake | Capture first notification of loss · Capture evidence | Supporting |
| | 4.2 Claims assessment | Triage claim · Check claim fraud · Assess loss | Core |
| | 4.3 Claims settlement | Calculate settlement · Pay claim · Recover costs | Supporting |
| **5 · Payments acceptance** | 5.1 Merchant onboarding | Underwrite merchant · Provision checkout and terminals · Set merchant pricing | Core |
| | 5.2 Payment processing | Authorise card payment · Tokenise card · Authenticate customer (SCA) | Core |
| | 5.3 Payment methods | Accept cards · Accept open banking pay-by-bank · Accept wallets | Core |
| **6 · Money movement** | 6.1 Collect payment | Collect by card · Collect by Direct Debit · Manage payment mandates · Retry and dunning | Supporting |
| | 6.2 Disburse funds | Pay out merchant · Pay out claim · Refund payment | Core |
| | 6.3 Settlement and reconciliation | Settle with card schemes · Reconcile payments · Post to ledger | Supporting |
| **7 · Risk, fraud and compliance** | 7.1 Fraud management | Score transaction fraud · Monitor merchant risk | Core |
| | 7.2 Disputes and chargebacks | Manage chargeback · Represent dispute | Supporting |
| | 7.3 Regulatory compliance | Monitor AML · Produce regulatory reports · Manage PCI DSS scope · Handle data subject requests | Supporting |
| **8 · Customer engagement** | 8.1 Marketing and acquisition | Manage campaigns · Manage leads · Run referral programme | Supporting |
| | 8.2 Customer communications | Send customer notification · Produce statements | Generic |
| | 8.3 Customer service | Manage support case · Provide self-service help | Supporting |
| **9 · Finance and corporate** | 9.1 Financial accounting | Maintain general ledger · Recognise revenue · Close period | Generic |
| | 9.2 Treasury | Manage client money · Forecast cash | Supporting |
| | 9.3 Corporate services | Procure goods and services · Manage people | Generic |
| **10 · Data and insight** | 10.1 Analytics and reporting | Report management information · Analyse customer behaviour | Supporting |
| | 10.2 Data management | Catalogue data · Manage data quality · Govern AI use | Supporting |

And the hot area, *Payments acceptance* and *Money movement*, as a mindmap down to L3:

```mermaid
mindmap
  root((Payments and money movement))
    Payments acceptance
      Merchant onboarding
        Underwrite merchant
        Provision checkout and terminals
        Set merchant pricing
      Payment processing
        Authorise card payment
        Tokenise card
        Authenticate customer
      Payment methods
        Accept cards
        Accept open banking
        Accept wallets
    Money movement
      Collect payment
        Collect by card
        Collect by Direct Debit
        Manage payment mandates
        Retry and dunning
      Disburse funds
        Pay out merchant
        Pay out claim
        Refund payment
      Settlement and reconciliation
        Settle with card schemes
        Reconcile payments
        Post to ledger
```

### Template 2: the application-to-capability heatmap

One row per L3 capability in the area you're studying. Fill it in with the teams, not for them.

```markdown
# Application-to-capability heatmap · Payments · month 1

Scoring: Redundancy 🟢 1 app · 🟠 2 apps with a recorded reason · 🔴 2+ apps with no reason
Tech health (team-assessed, 1–5): 🟢 4–5 · 🟠 3 · 🔴 1–2
Spend is monthly Azure plus SaaS, illustrative, from capability tags.

| L3 capability | Applications | Owning teams | Redundancy | Tech health | PCI scope | Spend | Disposition |
|---|---|---|---|---|---|---|---|
| Authorise card payment | commerce-payments, payhub | Checkout, Premium billing | 🔴 | 🟠 3 | Yes, twice | £31K | Consolidate in Payments core |
| Tokenise card | card-tokeniser, payhub-vault | Checkout, Premium billing | 🔴 | 🔴 2 | Yes, twice | £12K | Keep one vault, eliminate the other |
| Refund payment | refund-svc, payhub-refunds | Checkout, Premium billing | 🔴 | 🟠 3 | Yes | £6K | Consolidate |
| Collect by Direct Debit | payhub, dd-mandates | Premium billing | 🟢 | 🟠 3 | No | £8K | Migrate to Payments core |
| Retry and dunning | dunning-worker | Premium billing | 🟢 | 🟢 4 | No | £3K | Tolerate, reuse for merchants later |
| Pay out merchant | payout-scheduler, payout-api | Payouts | 🟢 | 🟢 4 | No | £19K | Invest |
| Reconcile payments | recon-batch, logic inside payhub | Finance integrations, Premium billing | 🔴 | 🔴 2 | No | £7K | Consolidate in recon-batch |
| Post to ledger | ledger-poster | Finance integrations | 🟢 | 🔴 2 | No | £4K | Tolerate until LedgerOne replacement |
| Manage chargeback | disputes-svc | Disputes | 🟢 | 🟠 3 | Yes | £5K | Tolerate |
| Send customer notification | payment-notifications, NotifyHub | Checkout, Customer comms | 🔴 | 🔴 2 | No | £2K | Eliminate in-house, use NotifyHub |

**Headline:** 5 of 10 payment capabilities are duplicated; 3 duplicates touch PCI DSS scope, 2 of them on both sides.
**Ask:** fund Payments core for 2 quarters; savings reported only when duplicates are switched off.
```

### Template 3: the value-stream map

```markdown
# Value stream · Get paid

**Stakeholder:** Merchant (small business taking card payments)
**Trigger:** "I want to take card payments."
**Value proposition:** Taking payments today, paid out next morning.
**Value stream owner:** VP Engineering, Commerce, with VP Product
**Outcome measures:** Time from application to first payment · Merchant activation rate · Next-day payout success rate

| Stage | 1 · Apply | 2 · Verify business | 3 · Set up checkout | 4 · Accept payments | 5 · Receive payout | 6 · Resolve disputes |
|---|---|---|---|---|---|---|
| Entry criteria | Merchant starts application | Application submitted | Merchant approved | Checkout live | Payments captured | Chargeback received |
| Exit criteria | Application complete | Merchant approved or declined | First test payment succeeds | Payment authorised and captured | Funds in merchant's bank | Dispute won, lost or accepted |
| Capabilities (L3) | Underwrite merchant | Verify business · Screen sanctions | Provision checkout · Set merchant pricing | Authorise card payment · Tokenise card · Score transaction fraud | Pay out merchant · Reconcile payments | Manage chargeback · Represent dispute |
| Applications | Onboarding web app | Onboarding service, KYB vendor | Merchant portal | commerce-payments, card-tokeniser | payout-scheduler, recon-batch | disputes-svc |
| Teams | Merchant onboarding | Merchant onboarding | Checkout and acceptance | Checkout and acceptance, Payments core (proposed) | Payouts | Disputes |
| Lead time (median) | 25 min | **3.5 days** | 1 day | 2 s | 18 h | 9 days |
| %C&A | 88% | **62%** | 91% | 99.2% | 97% | 80% |
| Main pain point | Long form | Manual document checks | Pricing set by hand | Two vaults, two PCI scopes | Reconciliation breaks | Evidence gathered by email |
| Improvement | Pre-fill from company registry | Automated KYB | Pricing rules engine | Payments core consolidation | Single reconciliation | Evidence upload in portal |

**Biggest constraint:** Stage 2. Fixing it moves the EU growth goal more than any payments change.
```

### Template 4: the team topology map

All 22 teams today, plus the proposed Payments core.

| # | Team | Type | Value stream or focus | Owns (L2 capabilities) | Main interactions |
|---|---|---|---|---|---|
| 1 | Quote and bind | Stream-aligned | Get covered | Quote and bind | Pricing and risk models: X-as-a-Service |
| 2 | Policy servicing and renewals | Stream-aligned | Stay covered | Policy servicing | Cloud platform: X-as-a-Service |
| 3 | Embedded insurance | Stream-aligned | Sell through partners | Partner management | Quote and bind: collaboration on partner API |
| 4 | Premium billing and collections | Stream-aligned | Get covered, Stay covered | Premium billing; *Collect payment moves to Payments core* | Payments core: collaboration for 2 quarters |
| 5 | Claims intake | Stream-aligned | Make a claim | Claims intake | Fraud and risk scoring: X-as-a-Service |
| 6 | Claims settlement | Stream-aligned | Make a claim | Claims assessment, Claims settlement | Payments core: X-as-a-Service for claim payouts |
| 7 | Merchant onboarding | Stream-aligned | Get paid | Merchant onboarding, Customer onboarding and KYB | Security engineering: facilitating |
| 8 | Checkout and acceptance | Stream-aligned | Get paid | Payment methods; *Payment processing moves to Payments core* | Payments core: X-as-a-Service |
| 9 | Payouts | Stream-aligned | Get paid | Disburse funds | Finance integrations: X-as-a-Service |
| 10 | Disputes and chargebacks | Stream-aligned | Get paid | Disputes and chargebacks | Payments core: X-as-a-Service |
| 11 | SMB app and web | Stream-aligned | All, for small-business owners | Customer account management | Many; watch cognitive load |
| 12 | Partner and broker portal | Stream-aligned | Sell through partners | Partner self-service | Embedded insurance: collaboration |
| 13 | Growth and acquisition | Stream-aligned | Get covered, Get paid | Marketing and acquisition | Data platform: X-as-a-Service |
| 14 | Customer support tools | Stream-aligned | All | Customer service | Customer communications: X-as-a-Service |
| 15 | Finance integrations | Stream-aligned | Internal: Finance | Settlement and reconciliation, Financial accounting integration | LedgerOne: tolerate |
| 16 | Customer communications | Stream-aligned | All | Customer communications, via NotifyHub | Every stream: X-as-a-Service |
| 17 | Cloud platform | Platform | Paved road, landing zones | Not business capabilities | All teams: X-as-a-Service |
| 18 | Data platform | Platform | Data products, Purview | Data management | All teams: X-as-a-Service |
| 19 | Pricing and risk models | Complicated-subsystem | Actuarial rating | Pricing and rating | Quote and bind, Renewals |
| 20 | Fraud and risk scoring | Complicated-subsystem | Fraud models | Fraud management | Checkout, Claims |
| 21 | Architecture enablement | Enabling | Decisions, paved road design | None | Facilitating, per engagement |
| 22 | Security engineering | Enabling | Secure by default | None | Facilitating, per engagement |
| 23 | **Payments core (proposed)** | Complicated-subsystem | Shared by Get covered and Get paid | Payment processing, Collect payment | X-as-a-Service to teams 4, 6, 8, 10 |

**Formation:** Payments core is formed from three engineers from team 8 and three from team 4, plus one new hire. It owns the surviving token vault and the PCI DSS scope for card processing.

### Template 5: the capability one-pager

One page per capability that's under discussion. This is what goes to an executive or into a funding request.

```markdown
# Capability one-pager · 6.1 Collect payment

**Definition:** The ability to take money owed to NexaCorp from customers, by card or Direct Debit,
including retries, mandates and refunds of collected amounts.
**L1:** Money movement · **Type:** Supporting (necessary, not a differentiator on its own)
**L3s:** Collect by card · Collect by Direct Debit · Manage payment mandates · Retry and dunning

**Value streams served:** Get covered (stage: Bind and pay) · Stay covered (stage: Renew) · Get paid (merchant fees)
**Business owner:** VP Engineering, Commerce · **Proposed owning team:** Payments core

**Today**
- Applications: payhub, dd-mandates, dunning-worker; card collection duplicated in commerce-payments
- Health: 🟠 3 of 5 · Incidents last quarter: 7, of which 4 in reconciliation
- Spend: £34K a month, illustrative
- Risk: two card-collection paths in PCI DSS scope

**Why it matters to the strategy**
- EU growth needs open banking collection; today it must be built twice.
- Failed premium collections cause involuntary policy lapses: lost customers we already paid to acquire.

**Target (in 2 quarters)**
- One collection capability, owned by Payments core, offered as an API to Premium billing and Checkout.
- One token vault, one PCI DSS scope for card collection.
- Involuntary lapse rate down from 3.1% to under 2% (illustrative).

**Ask now:** form the Payments core team for 2 quarters (7 engineers, 6 moved from existing teams, 1 new hire). The full consolidation budget follows as a costed business case.
**Savings:** run cost and audit effort of the retired path; reported by Finance only when it's switched off.
**Decision records:** RFC and ADR to follow, see Chapter 3.
**Review date:** end of quarter 2.
```

> **Mini-challenge:** Gayatri reads the one-pager and asks, "Why is Collect payment *supporting* and not *core*? Payments are our business." What do you say?

<details><summary>Answer</summary>

Payments are our business, and *Payment processing*, *Payment methods* and *Disburse funds* are core because merchants choose us for fast, reliable acceptance and next-day payouts. *Collect payment* is about taking money **we're owed**, mostly premiums. Customers don't choose NexaCorp because we collect their insurance premium brilliantly; they'd leave if we did it badly. That makes it supporting: it must be reliable and cheap, not unique. The classification changes how we invest: reliability and cost, not novel features.

</details>

## The Microsoft and Azure ecosystem

A capability map that lives only in a slide deck dies within a quarter. The trick is to wire it into the systems people already use every day, so it stays true. Here's how NexaCorp does that on Azure.

### The EA metamodel: what connects to what

Before choosing tools, decide what you're modelling and how the pieces relate. This is NexaCorp's starting **metamodel**: deliberately small, with the five entity types from Chapter 1 plus the links to Azure.

```mermaid
erDiagram
    VALUE_STREAM ||--|{ VALUE_STAGE : "has"
    VALUE_STAGE }o--o{ CAPABILITY : "is enabled by"
    CAPABILITY ||--o{ CAPABILITY : "parent of"
    CAPABILITY }o--o{ APPLICATION : "is realised by"
    TEAM ||--o{ APPLICATION : "owns"
    TEAM }o--o{ VALUE_STREAM : "is aligned to"
    APPLICATION }o--o{ DATA_DOMAIN : "reads or writes"
    TEAM ||--o{ DATA_DOMAIN : "owns"
    APPLICATION ||--o{ AZURE_RESOURCE : "runs on"
    AZURE_RESOURCE }o--|| COST_CENTRE : "is charged to"
    ADR }o--o{ APPLICATION : "governs"
    CAPABILITY {
        string id "for example 6.1"
        string name
        int level
        string type "core, supporting or generic"
        int maturity "1 to 5"
    }
    APPLICATION {
        string name
        string lifecycle "TIME disposition"
        int health "1 to 5"
    }
    AZURE_RESOURCE {
        string resourceId
        string capabilityTag
        string costCentreTag
        string ownerTeamTag
    }
```

The links that make it useful are the last few: **capability, application and team are tags on Azure resources**. That's how a box on a map becomes a number in Kamini's spreadsheet.

### SAP LeanIX and Ardoq: EA repositories for capabilities

Dedicated EA tools such as **SAP LeanIX** and **Ardoq** are built to hold exactly this metamodel: capabilities, applications, data objects, teams and their relationships, with lifecycle data and heatmap-style reports. Broadly, both let you:

- model a multi-level capability map and link applications to it;
- record application lifecycle, ownership and technical health, and produce heatmaps;
- import inventory from other systems, which may include cloud resources and SaaS management tools, depending on the integrations available;
- share views with non-architects.

Features, integrations and licensing change often, so check each vendor's current documentation before choosing, and run a short trial against your own capability map. At NexaCorp you start in a spreadsheet, prove the map in the board conversation, then move it into a tool in quarter 2. Whatever you pick, make the **capability IDs** in the tool the same IDs used in Azure tags, so they can be joined.

### Tagging Azure resources by capability and cost centre

You need three tags on every resource group, inherited by the resources inside:

| Tag | Example value | Source of truth |
|---|---|---|
| `capability` | `6.1-collect-payment` | The capability map (L2 ID plus a slug) |
| `cost-centre` | `CC-2140` | Finance |
| `owner-team` | `premium-billing` | The team catalogue and Microsoft Entra group |

Resource groups map to one application and one capability where possible. Shared resources, such as an AKS cluster used by many teams, get `capability: shared-platform` and are split later with cost allocation rules.

**Enforcing tags with Azure Policy.** Here's a custom policy that requires the `capability` and `cost-centre` tags on resource groups and checks the capability value against the official list. Start it in `Audit`, then switch to `Deny` once teams have had time to fix their resource groups.

```json
{
  "properties": {
    "displayName": "Resource groups must carry a valid capability and a cost centre",
    "mode": "All",
    "parameters": {
      "effect": {
        "type": "String",
        "allowedValues": ["Audit", "Deny", "Disabled"],
        "defaultValue": "Audit"
      },
      "allowedCapabilities": {
        "type": "Array",
        "metadata": { "description": "L2 capability IDs exported from the capability map" }
      }
    },
    "policyRule": {
      "if": {
        "allOf": [
          { "field": "type", "equals": "Microsoft.Resources/subscriptions/resourceGroups" },
          {
            "anyOf": [
              { "field": "tags['cost-centre']", "exists": "false" },
              { "field": "tags['capability']", "exists": "false" },
              { "field": "tags['capability']", "notIn": "[parameters('allowedCapabilities')]" }
            ]
          }
        ]
      },
      "then": { "effect": "[parameters('effect')]" }
    }
  }
}
```

Pair it with Azure's built-in **inherit a tag from the resource group** policy definitions, which use the `modify` effect so resources pick up their resource group's tags automatically. Check the exact built-in names in the Azure Policy built-in list. Assign both in an initiative at the top of the management group hierarchy, so every landing zone gets them, including the shadow subscriptions you brought in during Chapter 1.

To find what's still untagged, a quick Azure Resource Graph query does the job:

```kusto
resourcecontainers
| where type == "microsoft.resources/subscriptions/resourcegroups"
| where isempty(tostring(tags['capability'])) or isempty(tostring(tags['cost-centre']))
| project subscriptionId, resourceGroup, tags
| order by subscriptionId asc
```

> **Watch out!** The `allowedCapabilities` list is where EA meets automation. If it's maintained by hand in two places, it'll drift. Export it from the capability map, through a pipeline, into the policy assignment parameter. When a capability is renamed, the map changes and the policy follows.

> **Boundary check:** tags allocate cost; they don't create it or explain it. A resource group tagged `6.1-collect-payment` tells you where money goes, not whether it's well spent. And tags only cover Azure. SaaS invoices such as NotifyHub's need mapping to the same capability IDs by Finance.

**Edge cases and exceptions:**

- **A resource moves between resource groups.** If its tags change to the new group's, its cost history splits across two capabilities. Record moves in the change log, and don't compare months across the move without adjusting.
- **One resource genuinely serves two capabilities.** Tag it to the main one, or to `shared-platform` with a cost allocation rule. Never put two values in one tag; reports can't split them.
- **Tags set after the fact.** Check the current Cost Management docs for how far back tag inheritance applies to usage records before you promise Kamini a clean history.

### Cost Management views by capability

Once tags are in place, **Azure Cost Management** can group spend by the `capability` tag. NexaCorp sets up:

- a **saved cost analysis view** grouped by `capability`, shared with Finance and the VPs;
- **cost allocation rules** that split shared costs, such as the AKS cluster and the central Log Analytics workspace, across capabilities by an agreed proportion;
- Cost Management's **tag inheritance** setting, which applies subscription and resource group tags to usage records. Check the current docs for how it interacts with policy-based inheritance;
- **budgets and alerts** per capability for the most expensive ones, starting with *Payment processing*;
- **exports in FOCUS format** feeding a FinOps hub from the Microsoft FinOps toolkit, so the capability spend can be joined with business volumes such as payments processed. That's Chapter 6.

```mermaid
flowchart LR
    MAP["Capability map<br/>IDs and owners"] --> PIPE["Azure DevOps<br/>pipeline"]
    PIPE --> POL["Azure Policy"]
    POL --> RG["Tagged resource groups"]
    RG --> CM["Cost Management"]
    CM --> FH["FinOps hub<br/>FOCUS exports"]
    FH --> RPT["Spend heatmap<br/>by capability"]
    RPT --> BRD["Azure Boards<br/>investment epics"]
```

> 🔗 **Deep dive:** Per-team subscriptions under management groups, which make capability tagging much easier, are discussed in [Services · Principal interview · Q54 · thirty teams want their own subscriptions](#services-interview-principal/h-q54-thirty-teams-each-want-their-own-azure-subscriptions-how-do-you-govern-that-without-slowing-them-down).

### Azure Boards area paths per value stream

Capabilities explain *what* you invest in. **Azure Boards** is where the investment becomes work. NexaCorp sets up its portfolio project like this:

- **Area paths per value stream, then per team**: `NexaCorp\Get paid\Checkout and acceptance`, `NexaCorp\Get covered\Premium billing`, `NexaCorp\Shared\Payments core`.
- **A custom field on epics for the capability ID**, such as `6.1`, so you can query "everything we're spending on Collect payment this quarter" across value streams.
- **Iteration paths by quarter**, matching the capability-based planning cycle.
- **Delivery Plans** to show the payments consolidation across the four teams involved.

If your teams live in GitHub, the same idea works with **GitHub Projects**: a custom single-select field for value stream and a text field for capability ID, with saved views per value stream. NexaCorp uses Azure Boards for the portfolio and GitHub for code and ADRs, linked by work item references in pull requests.

> **Try this Monday:** Add a `capability` field to your epic template and fill it in for the current quarter's epics. In an hour you'll see which capabilities get the most investment and whether that matches the strategy. It usually doesn't.

## War stories

> **War story: the map that was really an org chart.** NexaCorp's first attempt at a capability map, drawn by the old EA team two years earlier, had six L1 boxes: Commerce, Insurance, Platform, Data, Finance and People. They were the six VPs' organisations. When Commerce took over partner sales in a reorganisation, the map was wrong overnight and nobody updated it. **Lesson:** the test for a capability map is whether it survives a reorganisation unchanged. If your L1s are named after departments, start again from what the business *does*.

> **War story: the heatmap that started a war.** In month 2, you circulate a technical health heatmap with *Claims assessment* coloured red. The VP whose organisation owns it hears about it from a peer before he hears it from you, and arrives in Sushant's office furious. The score was fair, but the method had never been agreed and he'd never seen it. **Lesson:** heatmaps are political. Agree the scoring method with every capability owner first, show each owner their own colours privately before anyone else sees them, and present red as "where we should invest", not "who failed".

> **War story: the inverse Conway manoeuvre that skipped the people.** At another company you once worked with, an architecture team redrew 12 teams around a beautiful new set of bounded contexts in a slide deck, and leadership approved it in one meeting. Six engineers resigned in the following quarter, including two of the only three people who understood the settlement engine. The new team boundaries were right on paper, but the cognitive load of the moved engineers had been ignored and nobody had asked them. **Lesson:** the inverse Conway manoeuvre is a *change management* exercise, not a drawing exercise. NexaCorp's Payments core is formed from volunteers, with a two-quarter collaboration period and Mohit and Nitin co-presenting the plan.

## Interview corner

**Q1. What is a business capability, and how is it different from a process or an application?**

A capability is *what* the business does, such as "Collect payment", without saying how, who or where. A process is *how* it's done: a sequence of steps. An application is *one implementation* that supports one or more capabilities. Capabilities are stable through reorganisations and re-platforming, which is why they're the right layer to map spend, applications and teams onto. More in the [Tier 1 interview bank](#ea-interview-tier1).

**Q2. How would you explain to a CEO why there are two payment services?**

In capability terms, without technology names: two products both need to take money, and nobody was made responsible for taking money, so each team built its own. Then the impact in money, risk and speed: roughly double run cost, double card-security audit scope, and every new payment method built twice. Then the link to strategy, the plan and an honest savings method. I'd back it with an application-to-capability table and a spend heatmap, but the CEO only needs the paragraph.

**Q3. What's the difference between a capability map and a value stream, and why do you need both?**

The capability map is the parts list: what the business can do. A value stream is how those parts line up to deliver an outcome to a stakeholder, stage by stage. You need both because duplication and investment gaps often appear where one capability serves several value streams owned by different leaders. The map shows *what*; the value stream shows *for whom* and *in what order*.

**Q4. Explain Conway's law and the inverse Conway manoeuvre with an example.**

Conway's law says systems copy the communication structure of the organisation that builds them. NexaCorp's Commerce and insurance engineering groups rarely talked, so they built two payment services that don't share anything. The inverse Conway manoeuvre designs the team structure you want first: a single Payments core team offering payment processing as a service to both value streams, so the architecture follows. It has to be done with the leaders and engineers involved, not drawn on a slide. See [Tier 2](#ea-interview-tier2) for the modernisation angle.

**Q5. How do you tie a capability map to cloud cost?**

Tag every resource group with a capability ID, cost centre and owning team; enforce the tags with Azure Policy, starting in audit and moving to deny; inherit tags onto resources; and allocate shared platform costs with cost allocation rules. Then group spend by the capability tag in Cost Management and export it, ideally in FOCUS format, to join with business volumes. The capability IDs in the policy should be exported from the capability map so they never drift.

## Check your understanding

1. **"Nitin's team" and "Payments Service" both fail as capability names. Why?**

<details><summary>Answer</summary>

One is a *who* (a team) and one is a *how* (an application). A capability names what the business does, so it survives reorganisations and re-platforming.

</details>

2. **Where is duplication most likely to hide?**

<details><summary>Answer</summary>

Where one capability serves two value streams owned by different leaders, as *Collect payment* served both *Get covered* and *Get paid*.

</details>

3. **What happens if you circulate a heatmap before agreeing its scoring method?**

<details><summary>Answer</summary>

The first owner who sees red challenges the method, rightly, and the conversation becomes about blame rather than investment, as with the *Claims assessment* war story.

</details>

4. **Two teams own two payment services. Will a consolidation project with a shared board produce one service?**

<details><summary>Answer</summary>

Not for long. Conway's law regrows the old structure unless one team owns the shared capability. That's the inverse Conway manoeuvre behind Payments core.

</details>

5. **Which would you build first for Kamini: the spend heatmap or the tagging policy?**

<details><summary>Answer</summary>

The tagging policy. Without `capability` and `cost-centre` tags, a third of resources can't be placed, so a spend heatmap would be guesswork.

</details>

## Key takeaways

- **A capability is what the business does**, not how, who or where. That's why it survives reorganisations and makes a good translation layer.
- **Three levels are enough.** L1 for the board, L2 for planning, L3 where you map applications and teams.
- **Value streams run across capabilities.** Duplication hides where one capability serves two value streams with two different owners.
- **Heatmaps turn technical facts into business decisions.** Colour by one measure at a time, and agree the scoring method first.
- **Capability-based planning funds gaps, not projects.** Link every investment to a strategic goal and a capability.
- **Conway's law is not optional.** If you want one payments platform, you need one team that owns it.
- **Team Topologies gives the vocabulary**: four team types, three interaction modes and cognitive load as the limit.
- **Wire the map into Azure.** Capability tags enforced by policy are what turn a diagram into Kamini's numbers.

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022), including the Series Guides on business architecture, business capabilities and value streams.
- Business Architecture Guild, *A Guide to the Business Architecture Body of Knowledge* (BIZBOK Guide), on capabilities and value streams; check the current edition.
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019), and teamtopologies.com.
- Melvin E. Conway, "How Do Committees Invent?", *Datamation* (1968).
- Eric Evans, *Domain-Driven Design* (Addison-Wesley, 2003), on core, supporting and generic subdomains.
- Karen Martin and Mike Osterling, *Value Stream Mapping* (McGraw-Hill, 2013), on lead time and percent complete and accurate.
- Simon Wardley, Wardley Maps, for evolution from genesis to commodity.
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018), and dora.dev.
- Thoughtworks Technology Radar, thoughtworks.com/radar, including the inverse Conway manoeuvre.
- FinOps Foundation, finops.org, and the FOCUS specification.
- Microsoft Learn: Azure Policy tag definitions and effects; Azure Resource Graph; Azure Cost Management cost allocation and tag inheritance; Microsoft FinOps toolkit and FinOps hubs; Azure Boards area paths and Delivery Plans; Cloud Adoption Framework guidance on tagging and landing zones.
- SAP LeanIX and Ardoq product documentation (check current features).
