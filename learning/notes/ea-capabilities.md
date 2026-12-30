---
title: Chapter 2 · Business capability maps and value streams
track: Enterprise Architecture
date: 2026-12-02
summary: How to describe what NexaCorp does as a three-level capability map, trace how value reaches customers through value streams, map 14 payment microservices onto both to expose duplication, turn it into heatmaps and investment decisions the board understands, and align 22 teams to value streams with Conway's law and Team Topologies.
---

Your coat is already on when one sentence arrives from outside: *Why do we have two payment services?* Two experts answer within four minutes, and outside engineering nobody understands a word. So the coat comes off again. After this chapter, you can draw what a company really does on one map, and answer such a question in plain words.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a business capability is.
- Build a capability map with three levels.
- Show how value streams cross capabilities.
- Use heatmaps to guide investment.
- Match team structure to the systems you want.

## In short

A **business capability** is something the business does. You describe it without saying *how* or *who*: "Collect payment", "Assess a claim", "Rate a risk". Capabilities change slowly. Org charts, applications and vendors change all the time. Because capabilities are stable, a **capability map** is the best translation between engineering and the board.

A **value stream** is the list of stages that gives a customer something of value, such as *Get covered* or *Get paid*. Capabilities are the building blocks. Value streams show how the blocks line up for a customer.

Put applications, teams and spend on top of both, and you get **heatmaps** (coloured maps of problems). They show where we pay twice, where the tech is getting worse, and where we spend too little.

So you can answer a CEO's question, such as "why do we have two payment services?", in his words and not yours.

Last, **Conway's law** says your systems copy the way your teams talk to each other. So if you want one payments platform, you need a team structure that will build one. **Team Topologies** gives the words for this. It has four team types and three ways for teams to work together. It also has a hard limit called cognitive load (how much a team can hold in its head).

## Words you need

| Word | Simple meaning |
|---|---|
| Capability | One thing the business is able to do |
| Capability map | A tree of all capabilities, in levels |
| L1, L2, L3 | Levels of the map: big area, main ability, specific ability |
| Value stream | The stages a customer goes through to get something |
| Heatmap | A map where colours show problems or spend |
| Token vault | A safe store that swaps card numbers for safe codes |
| PCI DSS | The security rules for handling card data |
| Dunning | Chasing a payment that failed |
| Lead time | Total time for a stage, including waiting |
| %C&A | How often work arrives complete and correct |
| Conway's law | System design copies team communication |
| Cognitive load | How much a team must hold in its head |
| Platform team | A team that builds tools other teams use themselves |
| TCO | Total cost of ownership: every cost over time |

## The organisational crisis

One line in an email costs you a whole weekend. While you read, try to answer it yourself, without a single technical word.

### Month 1, Thursday: the board pack question

It is 17:52 on the last Thursday of **month 1**. You have cleared the old review queue. Office hours are running. The first eight principles are out for comment. You are starting to feel useful, and you have just put your coat on.

Then **Rajesh**, the CEO, forwards an email from a board member. It is one line, under a slide from the quarterly board pack that lists "Payments platform investment".

*"Why do we have two payment services? Is this why the cloud bill went up?"*

Rajesh adds one line of his own: *"Can someone answer this in English by Monday? I'm cc'ing Seema, Vikram, Sandeep and Amit."*

You take your coat off again. Within four minutes, Sandeep and Amit have both replied to everyone. Each wrote a technical paragraph about why their service should stay.

A board member would not understand a single word of either one. You have one weekend to give the CEO a sentence he can say to the board.

### Friday, 09:00: two languages in one room

Vikram books a meeting room and gets everyone into it. The answers come quickly, and they are all true.

**Sandeep**, VP Engineering for Commerce, goes first. "Ours is `commerce-payments`. It runs on AKS with Azure SQL. It is event-driven. It handles card authorisation and 3-D Secure. It connects to the acquirer through a gRPC adapter. We built it for checkout on our merchant products. Now it also takes premiums for policies bought online. It is built to scale. The other one is basically a batch system."

**Amit** is the engineering manager whose team built the other one. He speaks calmly. "Ours is `payhub`. It collects insurance premiums by card and Direct Debit. It runs on Azure Functions and Cosmos DB, and it is not batch. It handles retries and dunning (chasing failed payments). `commerce-payments` does not. And we could not wait nine weeks for the review board to say if we were allowed to build it."

"We did wait," says Sandeep. "We were approved in week ten. By then `payhub` was in production, and nobody on the board knew it existed."

Both take card payments for small-business insurance premiums. Both talk to the same acquirer (the bank that processes card payments). Both have their own refund flow, their own fraud rules and their own on-call rota.

**Seema**, the CFO, has been taking notes. She puts her pen down. "I have heard about AKS, gRPC, Functions and Cosmos DB. I have not heard what it costs us to have two. I have not heard what we would save with one, or what the customer would notice. The board member is really asking if we spend money on the right things. Can anyone tell me what the £400K a month is buying, by what the business does?"

Silence.

You see that nobody in the room can answer. The company has no shared description of **what it does**. Engineering describes NexaCorp as services and clusters.

Finance describes it as cost centres. The board describes it as getting customers, keeping them and making margin. Product describes it as features.

These are four maps of the same place, and none of them match.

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

The box in the middle does not exist yet. This chapter's job is to build it.

### The weekend: what you find when you look

Over the weekend, you take the payments area apart with **Arjun**, the senior engineer you are mentoring. You find **14 microservices**. Arjun lists them on a whiteboard. Next to each one, you write in plain words what it does for the business.

By Saturday lunchtime the pattern is clear:

- Both payment services authorise cards.
- Both tokenise card numbers (swap them for safe codes), with **two separate token vaults**. So NexaCorp has two components under PCI DSS rules doing the same job.
- Both handle refunds.
- Both reconcile (match records) against the bank, in different ways. Most weeks they disagree by a few hundred pounds. Two teams spend time every month finding out why.

Also, a separate `payment-notifications` service sends receipts. At the same time, the customer communications team pays for NotifyHub, a notifications SaaS, to send everything else.

"So the answer to the board member," Arjun says, "is that we built the same thing twice. We organised by product, and nobody owned the part in the middle."

"That is the answer," you agree. "Now we need to say it so that Rajesh can repeat it to the board in one sentence. And Seema must be able to put a number on it."

> **Aha!** "Why do we have two payment services?" is not a technology question. It is an **ownership** question. Two value streams, *Get covered* and *Get paid*, both need to take money. Nobody named "take money" as one capability with one owner. So the duplication happened automatically.

## The framework in plain English

First you name what the company does. Then you put everything else on top: customers, systems, colours, money and teams.

### What a capability is, and what it isn't

**In plain English:** a capability is a short name for one thing the business can do, such as "collect payment". It ignores which team, system or vendor does it today. So it stays true while all of those change.

**The everyday analogy:** think of a restaurant. Its capabilities include *take bookings*, *cook food*, *serve tables*, *take payment* and *buy ingredients*. These were true when it opened with a paper diary and a cash tin. They will still be true when it has an app and contactless card machines. The chef may change, the booking software may change, the kitchen may be rebuilt. The capabilities stay the same. But a restaurant rarely gets a new capability, and NexaCorp gets one every year, when a new market or law arrives. So the map needs an owner and a review date.

A **business capability** is **what** the business does to reach its purpose. It leaves out, on purpose:

- **how** it is done (process, technology, application);
- **who** does it (team, department, vendor);
- **where** it is done (office, country, cloud region).

This is not fussiness. Because capabilities leave out those three, they stay stable through reorganisations, moves to new platforms and vendor changes. For example, NexaCorp may replace ClaimFlow one day, and *Manage claim* will still be on the map. That stability lets you put *everything else* on top of them and compare it over time.

Cover the right column with your hand first, and try to repair each name yourself.

| Draft name | Problem | Better capability name |
|---|---|---|
| "Payments Service" | That is an application | **Collect payment** and **Disburse funds** |
| "Sandeep's team" | That is a team | Whatever the team *does*, such as **Process card payment** |
| "Use ClaimFlow" | That is a vendor product | **Manage claim** |
| "Kubernetes" | That is technology | Not a business capability at all |
| "Improve onboarding" | That is a project | **Onboard merchant** |
| "Send the quote email after the rating engine returns" | That is a process step | **Generate quote** |
| "Customer" | That is a thing, not an ability | **Manage customer account** |

Most people name capabilities as **verb plus noun**, or as a noun phrase for an ability: *Rate risk*, *Settle claim*, *Merchant onboarding*. Pick one style and keep to it.

> **Watch out!** The most common mistake is to copy the org chart and call it a capability map. If your L1 capabilities match your VPs exactly, you have just drawn the org chart again. The test: would this map still be correct after a reorganisation? If not, start again.

**Worked example: naming the payhub satellites.** ("Satellites" here means the small services around `payhub`.) On Saturday morning, Arjun's first whiteboard draft used service names. You tested each with the three questions (how? who? where?):

| Arjun's first label | Fails on | Capability name |
|---|---|---|
| "payhub-vault" | How: it is an application | **Tokenise card** |
| "Amit's DD stuff" | Who: it is a team | **Manage payment mandates** and **Collect by Direct Debit** |
| "the Functions retry job" | How: it is technology | **Retry and dunning** |

The new list did something the service names could not do. It put `payhub-vault` and `card-tokeniser` in the same row. Two different names, one ability.

> **Boundary check:** a capability map says *what* the business does, never *how well* or *how*. It will not tell you why a process is slow (that is the value stream). It will not tell you how a system works (that is the architecture). And it is only stable at the right level of detail. If you name something too narrowly, it changes with every small product change.

**Edge cases and exceptions:**

- **A capability exists only because of one product.** *Provision checkout and terminals* exists because NexaCorp sells card terminals. That is fine: it is still an ability. Remove it from the map if the product line closes.
- **Two departments use different words for the same ability.** Finance says "collections". Product says "payment retries". Pick one name, record the other word in the map's glossary, and use the ID in tags so the words cannot drift apart.
- **A law creates a capability overnight.** The EU AI Act made "Govern AI use" a real ability for NexaCorp. Add it as soon as someone has to do it, even before anyone does it well.

### Levels: L1, L2, L3

**In plain English:** a capability map is a tree. A few big areas sit at the top for the board. Under each are a few abilities for planning. At the bottom are specific abilities, where you can attach real systems and teams.

**The everyday analogy:** a road atlas (book of maps). The first page shows the whole country, the next pages show regions, and only the city maps show single streets. You would not give a lorry driver the country page to find a warehouse. You would not give a government minister the street map to plan a motorway. But an atlas is complete at every level. A capability map only needs L3 detail where a decision is waiting.

Capability maps have levels. Three levels are enough for almost every purpose. For example, Rajesh talks about *Money movement*, Sandeep plans *Collect payment*, and Arjun looks for *Authorise card payment*.

| Level | Purpose | Audience | NexaCorp example | How many |
|---|---|---|---|---|
| **L1** | The big areas of what the company does | Board, CEO, CFO | **Money movement** | 8 to 12 |
| **L2** | The main abilities in each area | VPs, product leaders, portfolio planning | **Collect payment** | 3 to 6 per L1 |
| **L3** | Specific abilities you can map applications and teams to | Architects, engineering managers | **Authorise card payment** | 2 to 6 per L2 |

Going to L4 or L5 sometimes helps for one hot area, such as payments in a payments company. But it usually means you are describing a process. Stop at L3 by default.

Here is NexaCorp's map at L1 and L2. The full L3 version is in the templates section.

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

There are two more L1 areas, *Finance and corporate* and *Data and insight*. They are in the full table. They are supporting capabilities: necessary, but not where NexaCorp competes.

> **Mini-challenge:** Amit says, "Premium collection is an insurance thing. It should sit under Policy administration, not Money movement." Is he right?

<details><summary>Answer</summary>

He is half right, and the half matters.

- *Bill premium* means working out what a policyholder owes and when. It is special to insurance and belongs under Policy administration.
- *Collect payment* means actually taking the money by card or Direct Debit, retrying and reconciling. It is the same ability whether the money is a premium or a merchant's sale.

Separating the two is exactly what shows the duplication: two value streams use one *Collect payment* capability. If you put both under Policy administration, you hide the problem again.

</details>

**Worked example: how big does the map get?** NexaCorp's full table has 10 L1 areas, 29 L2s and 81 L3s. The board sees 10. Planning uses 29.

In month 1 you only needed L3 detail for one area, payments, which is 6 L2s and 19 L3s. That is a weekend's work, not three months of work.

> **Boundary check:** levels are about who reads them, not about truth. A capability is not "really" L2 or L3. You put it where it is useful. If the board keeps asking about one L3 (say, *Tokenise card* during a PCI DSS worry), move it up into the board view for a while. You do not need to redraw the tree.

**Edge cases and exceptions:**

- **An L3 belongs under two L2s.** *Refund payment* could sit under Payment processing or Disburse funds. Put it in one place and link to it from the other. A capability with two parents counts the spend twice.
- **One hot area needs L4.** Payments in a payments company sometimes does. Go deeper there only, and label the extra level so nobody copies it everywhere.

### Core, supporting and generic: not all capabilities are equal

**In plain English:** some capabilities are the reason customers choose you. Some are special to your business, but nobody chooses you for them. Some every company needs in the same form. Each kind deserves a different kind of investment.

**The everyday analogy:** a hospital. Its surgeons and their methods are core: patients travel for them. Its patient-records process is supporting: special to that hospital and essential, but nobody picks a hospital for its filing. Electricity, laundry and car parking are generic: every hospital needs them in the same way. A hospital that builds its own power generators by hand has the wrong priorities. But a hospital's core rarely moves. In a fintech, something that was core (say, taking cards online) can become generic in a few years.

Before you can decide where to invest, you need to know which capabilities make NexaCorp **different**. Domain-driven design (a way of modelling software around the business) gives us three kinds:

- **Core (differentiating)**: why customers choose NexaCorp. Pricing small-business risk in seconds. Paying merchants the next morning. Cover and payments together in one app.
- **Supporting**: necessary and special to NexaCorp, but not a reason to choose it. Policy servicing. Claims intake.
- **Generic (commodity)**: every company needs it and nobody wins by doing it better. Sending emails and SMS. Sign-in. General ledger (the main accounts book).

This classification drives the build vs buy decision in [Chapter 4](#ea-build-buy). It is also principle P2 from [Chapter 1](#ea-what-is): buy commodity, build differentiators.

> 🔗 **Deep dive:** The technical side of this is core, supporting and generic subdomains, and how they map to bounded contexts in code. It is covered in [Services · Ch 2 · Domain-Driven Design, made simple](#services-breaking-monolith/h-domain-driven-design-made-simple) and [Design Patterns · Ch 2 · Pattern: Bounded contexts and context mapping](#dp-modular-monolith-ddd/h-pattern-bounded-contexts-and-context-mapping).

A capability and a bounded context are not the same thing, though they often line up. A capability is a *business* view: what we do. A bounded context is a *software* view: the area where one model and one language apply.

One L2 capability often maps to one or two bounded contexts. If one bounded context covers several unrelated L2 capabilities, you have probably found a "big ball of mud" (tangled code with no clear parts).

**Worked example: classifying three capabilities with two questions.**

| Capability | Would a customer choose us for it? | Is it the same everywhere? | Type |
|---|---|---|---|
| Pricing and rating | Yes: quotes in seconds for difficult small-business risks | No | Core |
| Premium billing | No, but they would leave if it went wrong | No: NexaCorp's instalment rules | Supporting |
| Send customer notification | No | Yes | Generic |

The type then sets how you invest. Core gets the best engineers and new features. Supporting gets reliability at low cost. Generic gets bought.

> **Boundary check:** this classification is a business judgement, made with Product and Sales, not a technical one. It is also not a ranking of importance: generic *Sign-in* can still take NexaCorp offline. It tells you how to invest, not how much to care.

**Edge cases and exceptions:**

- **A supporting capability becomes a competitor's weapon.** A rival may start winning deals on "no failed premium collections". Then *Collect payment* moves towards core. Classify it again at the yearly review, with the evidence.
- **Every VP thinks their area is core.** Ask for customer evidence: a deal won or lost because of it. The deeper test is in [Chapter 4 · Core vs context](#ea-build-buy/h-core-vs-context-you-cook-the-food-you-rent-the-electricity).

### Value streams: how the blocks line up for a customer

**In plain English:** a value stream is the customer's journey from "I want something" to "I have it", split into a few big stages. It shows which capabilities must work together, in which order, so that one kind of customer gets one result.

**The everyday analogy:** a passenger's journey through an airport: check in, drop bags, security, board, fly. Passengers of every airline go through the *same* security lanes. Security is one capability that serves many journeys. If each airline ran its own lanes, the terminal would be twice as big for no benefit. But an airport has one operator who owns security for everyone. Until month 1, nobody at NexaCorp owned "take money" for everyone. That is the whole problem.

A capability map is a parts list. It does not tell you what the customer experiences. For that you need **value streams**.

A **value stream** is the set of stages, from start to end, that gives one specific result to one specific stakeholder (person with an interest). It has:

- a **trigger**: who starts it and why;
- a series of **stages**, each producing something of value;
- a **value proposition** at the end: what the stakeholder actually gets.

TOGAF's business architecture guidance and the Business Architecture Guild both use value streams this way. They are not processes. They do not list every step or decision, and they are not drawn as swim lanes (diagrams with one row per role). They are the *customer's* view of the journey. For example, *Get paid* has six stages. The email to a merchant about a missing document isn't one of them.

NexaCorp has five value streams:

| Value stream | Stakeholder | Trigger | Value proposition |
|---|---|---|---|
| **Get covered** | Small-business owner | "I need insurance for my shop." | Insured in under 10 minutes, paying monthly. |
| **Get paid** | Merchant | "I want to take card payments." | Taking payments today, paid the next morning. |
| **Make a claim** | Policyholder | "My shop flooded." | A fair decision fast, and the money paid. |
| **Stay covered** | Policyholder | Renewal date comes near or the business changes | Cover that changes with the business without paperwork. |
| **Sell through partners** | Broker, accountant or embedded partner | "My clients need cover and payments." | Sell NexaCorp products inside their own tools and earn commission. |

Here is *Get paid* drawn out, with the capabilities each stage needs under it.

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

And here is the moment when the meeting room understands. *Get covered* has a stage called **Bind and pay**, where the business owner pays the first premium. That stage needs **Collect payment** and **Process card payment**.

These are exactly the same capabilities that *Get paid* needs in stage 4. Two value streams, one set of capabilities. Two teams each owned a value stream.

Each built its own copy of the shared capability, because the capability had no owner.

> **Aha!** Value streams run *across* capabilities, and capabilities are *shared between* value streams. Duplication is most likely where one capability serves two value streams owned by two different leaders. Look there first.

#### Measuring a value stream

Each stage can have simple measures. The two that matter most come from value stream mapping in lean (a method for removing waste):

- **Lead time**: how long the stage takes, as the customer sees it, including waiting.
- **Percent complete and accurate (%C&A)**: how often the stage passes on work that the next stage can use without fixing, chasing or redoing.

For *Get paid*, your first rough numbers come from the support and product teams. Stage 2, *Verify business*, takes a median (middle value) of **3.5 days**, with a %C&A of **62%**. So more than a third of applications come back for more documents.

This slows down winning merchants far more than anything in the payments code. The capability map tells you which capability to invest in: **Business verification and sanctions**.

> **Mini-challenge:** stage %C&A multiplies along the stream. Use the *Get paid* figures in Template 3. Roughly what share of merchants get from *Apply* to *Receive payout* with no rework at any stage? And what if automated KYB (checking a business's identity) raised stage 2 to 90%?

<details><summary>Answer</summary>

Multiply stages 1 to 5:

- Today: 0.88 × 0.62 × 0.91 × 0.992 × 0.97 ≈ 0.48. So about half the merchants have at least one return on the way. (Stage 6, disputes, is not on every merchant's path.)
- With stage 2 at 90%: 0.88 × 0.90 × 0.91 × 0.992 × 0.97 ≈ 0.69.

Fixing one stage moves the whole stream by about 20 points. That is why the chapter calls *Verify business* the biggest constraint. Treat this as a rough guide: it assumes the returns at each stage are independent.

</details>

> **Boundary check:** a value stream is not a process map. It will not show decision points, hand-offs inside a stage or system calls, and it should not. If people start adding swim lanes, they have moved to process design. That belongs to the teams that own each stage.

**Edge cases and exceptions:**

- **Two value streams look like one.** *Get covered* and *Stay covered* share many capabilities. But they have different triggers and different owners, so keep them apart. Merge only if trigger, stakeholder and value proposition all match.
- **An internal value stream.** Finance's month-end close is a real value stream with an internal stakeholder. Map it if decisions depend on it. But do not let internal streams push the five customer streams off the board's page.

### Where the waiting hides in a value stream

**In plain English:** most of the time a customer's request takes is often spent waiting, not being worked on. So faster tools may change very little.

**The everyday example:** you take a jacket to a tailor. The sewing takes twenty minutes, but the jacket hangs on a rail for two weeks. A faster sewing machine saves you almost nothing.

Before anybody buys anything, split the time of each stage into two parts:

- **Touch time:** somebody, or a system, is really working on the case.
- **Waiting time:** the case is in a queue, or it waits for a document, a person or an outside company.

Then work through these steps:

1. Follow about 20 finished cases from start to end. Use their real time stamps, not what people remember.
2. For each wait, write down who you're waiting for and why.
3. Mark which waits are yours, and which belong to someone you don't control.
4. Attack the biggest wait that is yours first. Ask for all missing items in one go. Check documents at the moment they arrive. Give every waiting step a time limit and a reminder.

This table shows one application, with numbers that are for illustration.

| Part | Time | Who controls it |
|---|---|---|
| Work by your staff | 2 hours | You |
| Waiting in your own queues | 3 days | You |
| Waiting for the customer's papers | 6 days | Partly you |
| Waiting for an outside company | 8 days | Not you |

Here, software that halves the staff work saves one hour out of about 17 days. Clearing your own queues can save three days. The outside 8 days stay, unless you can start that step earlier or run it beside another.

**When not to bother:** if a stage is busy all day and work piles up behind it, speed at that stage does matter.

**The mistake people make:** they measure how long their own system takes to answer, call it the process time, and improve the smallest part.

### Mapping capabilities to applications

**In plain English:** for each specific capability, write down which systems do it today. Where two systems do the same job, you have found something to ask about.

**The everyday analogy:** a hospital's list of equipment. List every scanner by what it does and which ward bought it. You may find that two wards on the same corridor each bought an expensive ultrasound machine, and each sits unused half the week. Nobody planned it; each ward solved its own problem. But two machines can be shared from tomorrow. Two payment services with two token vaults cannot. Joining them is a migration (a planned move), not a change to a calendar.

Now put the applications on top. For each L3 capability, list the applications, services or SaaS products that support it. Arjun's whiteboard becomes this table for the payments area.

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
| `payout-api` | Payouts | Shows payout status to merchants | Pay out merchant |
| `recon-batch` | Finance integrations | Matches bank statements to payments | Reconcile payments |
| `ledger-poster` | Finance integrations | Posts payments to LedgerOne | Post to ledger |
| `disputes-svc` | Disputes and chargebacks | Handles card-scheme chargebacks | Manage chargeback |
| `payment-notifications` | Checkout and acceptance | Sends payment receipts by email | Send customer notification |

"`card-tokeniser` and `payhub-vault`," says Amit. "I've never seen those two names side by side."

"And the names didn't tell us anything," says Arjun. "The last column does. Read only that one."

Count the duplicates:

- **Authorise card payment**: 2 implementations.
- **Tokenise card**: 2 implementations, and *both* under PCI DSS rules.
- **Refund payment**: 2 implementations.
- **Reconcile payments**: really 2, because `payhub` does its own reconciliation inside.
- **Send customer notification**: `payment-notifications` does the same job as NotifyHub, which the rest of the company already pays for.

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

Ask a question about any capability that has two arrows coming into it. Not every duplicate is wrong. Sometimes two implementations are needed because the requirements are very different.

But every duplicate should be *chosen on purpose* and recorded in an ADR (architecture decision record). For example, a second vault for a region with its own data rule is a choice. A second vault that nobody knew about is an accident. A board member should not be the one who finds it.

> 🔗 **Deep dive:** Services may share capabilities in a very tangled way. Then you may have a distributed monolith (services that must change together) and not true microservices. To learn how to spot one, and when to join services again, see [Services · Ch 2 · The distributed monolith: the worst of both worlds](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds) and [Services · Principal interview · Q41 · diagnosing a distributed monolith](#services-interview-principal/h-q41-how-do-you-diagnose-a-distributed-monolith-and-when-would-you-merge-microservices-back-together).

**Worked example: following one duplicate to its cost.** Take *Tokenise card*, with its two applications, and follow the trail from there:

1. Two vaults means two key-management set-ups, two sets of access reviews and two sets of PCI DSS evidence each year.
2. Template 2 puts its spend at £12K a month, illustrative, with tech health 🔴 2.
3. Every change that collects cards must decide *which* vault. This is the extraneous cognitive load (extra thinking that is not the real job) you will meet in Team Topologies below.

One row of a table became a cost, extra compliance work and an argument about team design. That is why it is the most important document of the month.

> **Boundary check:** mapping shows *that* two applications support a capability, not that the duplication is wrong. Two implementations can be right when the requirements really differ (say, a regulated region with its own data residency rule, which says where data must stay). The map raises the question. An ADR answers it.

**Edge cases and exceptions:**

- **One application supports many capabilities.** LedgerOne supports a dozen. Map it to each one. Do not count it as a "duplicate" of a capability it only touches a little. Mark the main capability, and note the rest.
- **A SaaS product covers capabilities you would like to keep separate.** NotifyHub covers notifications and some marketing. Map it to both, and watch it using Chapter 4's lock-in terms.
- **A shared library, not a service.** Two services that use the same tokenisation library are one implementation with two deployments. Map by who owns the logic, not by counting processes.

### Heatmaps: colouring the map

**In plain English:** take the capability map and colour each box by one thing you care about. For example: how many systems do it, how healthy they are, or what it costs. The colours turn a long technical list into a picture an executive can read quickly.

**The everyday analogy:** a traffic map on a sat-nav. You do not need to read the speed of every car. You see red roads and green roads and choose your route. But sensors measure the traffic. Most heatmap scores are judgements made by people, and people disagree. That is why you must agree the scoring method first.

A **heatmap** is the capability map coloured by one measure at a time. It is the most convincing picture in enterprise architecture, because an executive can read it in ten seconds. You will build four for NexaCorp.

| Heatmap | Question it answers | How to score each capability | Data source |
|---|---|---|---|
| **Redundancy** | Where are we paying twice? | Number of applications supporting the same L3: 1 is green, 2 is amber, 3 or more is red | The application-to-capability mapping |
| **Technical health** | Where is the tech getting worse? | The team scores maintainability, security findings, incident rate and end-of-life parts (no longer supported) | Team survey, Defender for Cloud, incident data |
| **Investment gap** | Where does strategy need more than we give? | Strategic importance minus current investment | Strategy, portfolio budget |
| **Spend** | Where does the money go? | Monthly cloud and SaaS spend by capability | Azure tags in Cost Management, SaaS invoices |

Here is the first combined view for a few capabilities. The money figures are illustrative.

| L2 capability | Type | Redundancy | Tech health | Strategic importance | Monthly run cost, illustrative | Verdict |
|---|---|---|---|---|---|---|
| Pricing and rating | Core | 🟢 1 app | 🟢 Good | 🔴 Very high | £22K | **Invest**: it is our advantage |
| Payment processing | Core | 🔴 2 apps, 2 PCI scopes | 🟠 Mixed | 🔴 Very high | £61K | **Consolidate**, then invest |
| Collect payment | Supporting | 🔴 2 apps | 🟠 Mixed | 🟠 High | £34K | **Consolidate** |
| Merchant onboarding | Core | 🟢 1 app | 🔴 Poor, manual checks | 🔴 Very high | £14K | **Invest urgently** |
| Disburse funds | Core | 🟢 1 app | 🟢 Good | 🔴 Very high | £19K | **Protect** |
| Claims intake | Supporting | 🟠 ClaimFlow plus a custom form | 🟠 Mixed | 🟠 High | £11K | **Simplify** |
| Customer communications | Generic | 🔴 NotifyHub plus 3 in-house senders | 🔴 Poor | 🟢 Low | £9K | **Retire in-house**, use NotifyHub |
| General ledger | Generic | 🟢 LedgerOne | 🔴 Poor, end of life | 🟠 Medium | £27K | **Replace with a product**, over time |

"Payment processing is red," says Sandeep. "Does that mean my service is bad?"

"No. Look at the column," you say. "It's *Redundancy*. It counts two apps for one job."

"So Amit and I are both red?"

"Neither of you is. The *capability* is red."

Read the last column aloud and you have a strategy. That is the point of heatmaps: they turn hundreds of technical facts into a few business decisions.

Here is the same information as a quadrant (a chart with four boxes). It compares how much a capability makes NexaCorp different with how healthy it is today.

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

NexaCorp's money should go next to the bottom-right box: **Payment processing** and **Merchant onboarding** are core and unhealthy. In the bottom-left box, NexaCorp should *stop* spending engineering time: buy, or move everything onto one product.

> **Watch out!** Heatmaps are opinions with colours. Every score needs a written method and an owner. If not, the first VP who dislikes a red square will ask "says who?", and they will be right to ask. Agree the scoring rules with the VPs *before* you colour anything.

**Worked example: scoring *Payment processing* in public.** You score it with Sandeep and Amit in the room, using the agreed method:

| Measure | Method | Evidence | Score |
|---|---|---|---|
| Redundancy | Count of applications per L3 | Authorise card payment and Tokenise card each have 2 | 🔴 |
| Tech health | Team survey plus security findings plus incidents | Authorise card payment 🟠 3, Tokenise card 🔴 2 | 🟠 |
| Strategic importance | Board strategy | On the EU growth path | 🔴 Very high |

Nobody argued with the colours, because each one came from a rule they had agreed the week before.

> **Boundary check:** a heatmap squeezes detail into one colour, and this hides things. An amber L2 can contain one green L3 and one red L3. Before any money moves, look at L3 and at the real applications.

**Edge cases and exceptions:**

- **Colour alone leaves some readers out.** Some people cannot tell red from green. Always add a label or symbol (as the tables here do with "2 apps" or "Poor").
- **Old scores.** A tech-health score from last year is worse than no score, because it looks official. Put the date of the last check on every heatmap.
- **Mixed units.** If you average cost, health and redundancy into one "overall" colour, you hide the reason behind it. Use one measure per heatmap, as the chapter says.

#### The spend heatmap, and why tagging comes first

Seema's question was about money, so the spend heatmap matters most to her. Here is the problem: in month 1 you cannot build it, because about a third of NexaCorp's Azure resources have no useful tags (labels on cloud resources).

You and Ritu spend two weeks tagging resource groups by `capability` and `cost-centre` (the Azure section shows how). The first rough split of the £400K looks like this.

```mermaid
pie title Azure spend by value stream after first tagging pass, illustrative
    "Get paid" : 136
    "Get covered" : 72
    "Make a claim" : 32
    "Shared platform" : 56
    "Data and analytics" : 44
    "Still untagged" : 60
```

The figures are in £K a month and illustrative. Two things are clear. *Get paid* is a third of the bill, and the payments duplication is inside it.

And £60K still has no tags, which is the target for month 2. [Chapter 6](#ea-finops) turns this into proper unit economics (cost per unit of business), such as cost per policy and cost per payment.

> 🔗 **Deep dive:** For a worked guide to cost per unit of business, such as cost per order, see [Services · Principal interview · Q56 · cost per order and the FinOps operating model](#services-interview-principal/h-q56-what-s-swiftbite-s-cost-per-order-and-how-would-you-set-up-a-finops-operating-model).

### Capability-based planning and investment decisions

**In plain English:** do not ask teams "what projects do you want?". Ask "which abilities does the strategy need to be better, and how far are we from that?" Then pay to close those gaps. For example, "we want open banking" is a project. "*Payment methods* must go from level 2 to level 4" is a gap.

**The everyday analogy:** a family's house budget. The family wants a new kitchen, a garden office and a home cinema. The surveyor (building checker) says the roof leaks. Capability-based planning means you fix the roof first. The goal ("a dry house we can sell in two years") depends on it, even though nobody asked for a roof.

But a house has one person who holds the budget. A company has several VPs, each with a kitchen they want. So the gaps must be agreed openly.

**Capability-based planning** means you decide where to invest by asking which capabilities must improve to meet the strategy. You do not start by asking which projects teams want to do. TOGAF describes it, and most mature portfolio teams use some form of it.

The idea is simple:

1. **Start from strategy.** NexaCorp's board strategy for the next two years has three goals. Double the merchants in the EU, and cut claims handling time in half. Grow gross margin (profit after direct costs) by lowering the cost to serve.
2. **Ask which capabilities each goal depends on.** Doubling EU merchants depends on *Merchant onboarding* and *Business verification and sanctions*. It also depends on *Payment methods* (open banking matters more in some EU markets).
3. **Compare the maturity (how good) you need with the maturity you have.** The gap is what you need to invest.
4. **Pay for the gaps, not the projects.** Teams suggest projects *against* a capability gap.

| Strategic goal | Capability that must improve | Current maturity, 1 to 5 | Target maturity | Gap | Investment idea |
|---|---|---|---|---|---|
| Double EU merchants | Merchant onboarding | 2 | 4 | 2 | Automated business verification, fewer manual checks |
| Double EU merchants | Payment methods | 2 | 4 | 2 | Open banking pay-by-bank in one place, not two |
| Halve claims handling time | Claims assessment | 2 | 4 | 2 | Automated triage (sorting by urgency), better use of ClaimFlow |
| Grow gross margin | Payment processing | 2 | 4 | 2 | Move onto one payments platform |
| Grow gross margin | Customer communications | 1 | 3 | 2 | Retire in-house senders, use NotifyHub |

Look at the row for **Payment methods**. With two payment services, adding open banking means building it **twice**. So consolidation (joining into one) is now more than a cost saving. The EU growth goal cannot happen on time without it. That sentence gets a board's attention.

**Worked example: five gaps, one budget.** All five rows above have a gap of 2, so the gap alone cannot put them in order. You add two columns with the VPs (illustrative):

| Capability | Gap | Goals it serves | Rough effort | Rank |
|---|---|---|---|---|
| Payment processing | 2 | EU growth *and* margin | Large | 1 |
| Merchant onboarding | 2 | EU growth | Medium | 2 |
| Payment methods | 2 | EU growth, but blocked until consolidation | Medium | 3 |
| Customer communications | 2 | Margin | Small | 4, but quick |
| Claims assessment | 2 | Claims time | Medium | 5, this year |

Two things decided the order. *Payment processing* serves two goals and unblocks *Payment methods*. And *Customer communications* is small enough to do at the same time. A dependency, not a vote, set the order of the top three.

> **Boundary check:** maturity scores of 1 to 5 are rough judgements made by teams. They are good for finding gaps and very bad for exact comparison. A "2" in Claims and a "2" in Payments are not the same distance from a "4". Use them to start the conversation, then cost the options properly.

Here is how a capability-based investment decision now moves through quarterly planning.

```mermaid
sequenceDiagram
    participant CEO as Rajesh CEO
    participant CFO as Seema CFO
    participant EA as You
    participant VPC as Sandeep VP Commerce
    participant VPP as Divya VP Product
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

Notice who is missing: nobody asks which programming language either service uses. Those questions matter, and an RFC and an ADR will answer them in [Chapter 3](#ea-adr-rfc). But they are not the board's questions.

Notice also what Seema *does not* do: she does not release a big budget just because of a heatmap. The full consolidation needs a business case with costs, and getting it past her is a separate story in [Chapter 10](#ea-exec-communication).

#### Answering the CEO in his language

By Monday, Rajesh has his answer. It is one paragraph, written so he can repeat it word for word:

> *"We have two payment services because two of our teams both needed to take money from customers. One team serves insurance customers and one serves our payments products. We never made one team responsible for taking money. It costs us roughly twice as much to run and secure. It doubles the size of our card-security audit. And every new way to pay, like open banking for the EU, gets built twice. From today we stop building payment features twice. We are forming one team to own taking money. We cannot double our EU merchants on time without joining the two services, so we will bring you a plan with costs. Finance will report savings only after the old service is switched off."*

Notice what it has: the **cause** (no owner for a capability), the **impact** in money, risk and speed, the **link to strategy**, the **plan** and **honesty** about savings. Notice what it does not have: AKS, gRPC, Cosmos DB, microservices. [Chapter 10](#ea-exec-communication) is all about writing like this.

> **Try this Monday:** Take one question about technology that an executive asked last month. Write your answer again without any technology names. If you cannot, you do not yet have a capability map for that area.

#### Application disposition: what happens to each application

When each capability has a verdict, every application that supports it gets one too. A common, simple scheme is **TIME**: Tolerate, Invest, Migrate, Eliminate. Here is how applications move through it.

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

For payments:

- The payment service that survives goes to **Invest**.
- The other goes to **Migrate** and then **Eliminate**.
- `payment-notifications` goes straight to **Eliminate** (NotifyHub takes over).
- LedgerOne stays at **Tolerate** until finance replaces it in year 2.

### Funding teams, not projects

A capability plan fails if money still arrives project by project. A project is paid for once, has an end date, and its team splits up. The software stays, and now nobody owns it.

**The everyday example:** you can pay a builder once to plant a garden. It only stays a garden if somebody is paid to look after it every week.

In **product funding**, you pay for a long-lived team that owns a capability. The team decides what to build next, within agreed goals. This table compares the two.

| Question | Project funding | Product funding |
|---|---|---|
| What is approved? | A list of features | A team, for a period |
| How is success judged? | On time and on budget | A business result moved |
| Who runs it afterwards? | Another team | The same team |
| Where does technical debt go? | To a later project, if any | Into the team's own backlog |
| How do plans change? | A change request | At the next review |

**How to move, step by step:**

1. Pick one capability that changes often, such as payments.
2. Add up what its projects and support cost in a normal year.
3. Fund one team with that money, with two or three measures of success.
4. Review every quarter: results, cost and what comes next.
5. Increase, keep or reduce the funding. Then add the next capability.

For illustration, say NexaCorp ran four payment projects and a support contract last year. It now funds one team of eight with the same money. The measures are failed payments, time to add a payment method and run cost per payment.

Finance still has rules to follow. Some work may count as an asset and some as a running cost. Agree with Finance how the team will record time, before the change.

**When to use it:** for capabilities that are core and never finished. **When not to:** a one-off job with a clear end, such as moving out of a data centre, is fine as a project.

**The common mistake** is to rename projects "products" and change nothing else. If the team still breaks up at the end, or can't choose its own next step, it's still a project. The second mistake is funding with no review, so a team keeps its money after the value has gone.

### Conway's law: your systems copy your org chart

**In plain English:** teams build systems that copy how the teams talk to each other. If two groups rarely talk, their systems will not talk either, and they will often build the same thing twice.

**The everyday analogy:** two road crews build a bridge from opposite river banks, with no radio between them. Each crew builds a very good half. In the middle, the halves are a metre apart. The bridge shows the missing radio, not a lack of skill. But on a bridge, you see the gap on day one. In software it can hide for years, until a board member asks why there are two payment services.

In 1968, Melvin Conway noticed that organisations which design systems produce designs that copy their own communication structures. It is now called **Conway's law**, and NexaCorp is a perfect example.

- Sandeep's Commerce organisation needed to take card payments. It built a payment service.
- The insurance engineering group, where Amit's team sits, needed to take premiums. It built a payment service.
- The two groups had different leaders, different planning cycles and no shared meeting. They did not talk much. So the systems did not either.

Nobody decided to have two payment services. The org chart decided.

```mermaid
flowchart TB
    subgraph org["Org structure, month 1"]
        O1["Commerce org<br/>Sandeep"]
        O2["Insurance engineering<br/>includes Amit's team"]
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

The **inverse Conway manoeuvre** turns this around. Thoughtworks made the phrase popular, and *Team Topologies* develops it. If Conway's law will happen anyway, **design the team structure you want, and let the architecture follow**.

Do you want one payments platform? Create one team that owns it, with a clear interface for the teams that use it. If you leave the two teams as they are, the two services will grow back, however many consolidation projects you run.

> 🔗 **Deep dive:** For Conway's law applied to service boundaries, with a worked example, see [Services · Ch 2 · Conway's Law: your architecture will copy your org chart](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart). To learn how a team actually finds the natural dividing lines in a business area, see [Services · Ch 2 · Event storming: how SwiftBite found its seams](#services-breaking-monolith/h-event-storming-how-swiftbite-found-its-seams).

> **Ivory tower alert:** The inverse Conway manoeuvre is a powerful idea, and enterprise architects love it a little too much. You do not own the org chart. Vikram and the VPs do. Your job is to show them the link between team design and system design, with evidence, and to recommend. If you redraw teams on an architecture slide without the people who lead them, you will lose every supporter you have.

**Worked example: tracing the reconciliation mess.** Why does `recon-batch` "reconcile both, badly", while `payhub` also reconciles inside itself?

1. Finance integrations sits in a different group from both payment teams, and talks to them only through tickets.
2. When `payhub` launched, its team needed reconciliation in days, not a place in a ticket queue. So they built their own.
3. `recon-batch` then had to handle two formats that it never agreed with anyone.

Three steps, all about how teams talk, none about technology. The fix is not a better batch job. It is one owner for *Reconcile payments*, and a contract (agreed rules) between that owner and Payments core.

> **Boundary check:** Conway's law is about *communication*, not boxes on the org chart. Two teams in different departments who meet every week can build well-connected systems. Two teams in the same department who never talk will not. And it is a strong tendency, not a law of physics: clear contracts and shared meetings can push against it.

**Edge cases and exceptions:**

- **Vendors are teams too.** NotifyHub's product team is part of your communication structure. The thin `notify-adapter` in Chapter 4 is a decision based on Conway's law: one NexaCorp team talks to the vendor, so that twenty teams do not have to.
- **Remote teams in many time zones.** Talking gets harder as time zones get further apart. So systems split along time zones unless you design the interfaces on purpose.

> **Mini-challenge:** Vikram suggests keeping both payment teams as they are and running a "consolidation project" with a shared Jira board. Using Conway's law, predict what happens within a year.

<details><summary>Answer</summary>

The project joins some code. Then the two teams start adding features to "their" side again, because they still have separate leaders, plans and on-call rotas. Within a year there are two payment code paths behind one name.

Without one team that owns the shared capability, the old communication structure grows the old architecture again. That is why the proposal creates Payments core instead.

</details>

### When two teams build the same service

**In plain English:** two teams have solved the same problem twice, and both solutions are live. The code is the easy part. The hard part is that each team has a reason to defend its own.

**The everyday example:** two neighbours each buy a lawn mower for one shared garden. Neither did anything foolish. They just never talked before shopping.

Treat it as a gap in how the company shares information, not as bad behaviour. Then work in this order:

1. **Put the facts on one page.** Users, volume, cost, known faults, and what each service does that the other can't.
2. **Agree how you'll decide, before you compare.** List the criteria and their weights with both leaders. Name one owner of the decision.
3. **Compare and decide.** Keeping both is allowed, if they serve truly different needs. Write the decision down with its reasons.
4. **Plan the move.** Name the dates, who moves which caller, and when the old service is switched off.
5. **Give the other team real work.** A clear new mission keeps good people. It also shows that losing a comparison isn't a punishment.
6. **Fix the cause.** Publish a list of who owns which capability. Ask teams to share a short proposal before they build something new.

For example, two services both take card payments. One handles more volume, but the other handles refunds properly. If you agreed that refunds count most, the choice isn't about who shouted louder.

**When to leave it alone:** two small tools that cost little and don't share data may not be worth a merge.

**The mistake people make:** they compare first and choose the criteria later. Then each team believes the rules were picked to make it lose.

### Team Topologies in one page

**In plain English:** design teams around the flow of work to customers. Give them platforms and specialists that reduce what each team must know. Never give a team more than it can hold in its head.

**The everyday analogy:** a hospital again, seen as teams. Ward teams look after patients from start to end (stream-aligned). The pathology lab does specialist tests on samples the wards send (complicated-subsystem). Facilities keeps power, beds and IT running for everyone (platform). A visiting specialist nurse teaches a ward a new method, then moves on (enabling). But hospital roles are fixed by profession. Software teams can change type, and working closely together is meant to end.

*Team Topologies*, by Matthew Skelton and Manuel Pais (2019), gives simple, shared words for designing teams around the flow of change. It has three big ideas.

#### Four team types

| Team type | What it does | NexaCorp examples |
|---|---|---|
| **Stream-aligned** | Works on one flow of work, usually a value stream, product or user journey. Owns it from start to end and delivers straight to customers. Most teams should be this type. | Quote and bind; Merchant onboarding; Claims intake; Premium billing and collections; Checkout and acceptance |
| **Platform** | Provides internal services that make life easier for stream-aligned teams. They use it like a product, and can help themselves | Cloud platform, which is Ritu's team; Data platform, under Nisha |
| **Enabling** | Specialists who help stream-aligned teams learn a new skill, then step back. Temporary by design, for each piece of work. | Architecture and engineering enablement, which is you; Security engineering |
| **Complicated-subsystem** | Owns a part that needs deep specialist knowledge, such as maths or a hard protocol, so stream-aligned teams do not need it | Pricing and risk models, which is actuarial (insurance maths) rating; Fraud and risk scoring |

#### Three interaction modes

| Mode | What it means | Good for | Bad if it lasts too long |
|---|---|---|---|
| **Collaboration** | Two teams work closely together for a set time | Finding a new boundary or building something new together | High cognitive load, unclear ownership |
| **X-as-a-Service** | One team uses what another provides, through a clear interface, with very little joint work | Mature, well-understood services such as the paved road (the easy standard way) | Slow to change if the interface is wrong |
| **Facilitating** | One team helps another learn or remove a blocker | Enabling teams coaching stream-aligned teams | Creates dependency if the enabling team never leaves |

The interaction modes are meant to **change over time**. Collaboration is expensive. It should usually end in X-as-a-Service when everyone understands the boundary. For example, Premium billing and Payments core will work side by side for two quarters. After that, Premium billing only calls the API.

#### Cognitive load

The third idea is the one that changes minds: **a team can only own as much as it can hold in its head**. *Team Topologies* takes three types of cognitive load from psychology:

- **Intrinsic**: how hard the job itself is, such as understanding card scheme rules.
- **Extraneous**: distracting work that is not the job, such as fighting a deployment pipeline or working out which of two token vaults to use.
- **Germane**: useful learning about the business area itself, such as how merchants really use payouts.

The goal is to **make extraneous load as small as possible** (that is what the platform and paved road are for). Then teams have room for germane load. Today Amit's team owns premium billing logic *and* card authorisation *and* a token vault *and* Direct Debit mandates *and* dunning *and* reconciliation.

That is too much intrinsic load for one team of seven. It is one reason their incident rate is high.

> **Aha!** Cognitive load is the most convincing argument for team design you will ever make, because engineering managers *feel* it. "Your team owns too much to be good at any of it" works far better than "this breaks the capability model".

**Worked example: Amit's team, before and after.**

| Owned by Premium billing | Before | After Payments core forms |
|---|---|---|
| Premium billing logic | Yes | Yes |
| Card authorisation | Yes | No: Payments core |
| Token vault and PCI DSS evidence | Yes | No: Payments core |
| Direct Debit mandates | Yes | No: Payments core |
| Dunning | Yes | No: Payments core |
| Reconciliation | Yes, internally | No: Finance integrations |
| **Things to hold in your head** | **6** | **1, done well** |

"You're taking five things away from us," says Amit.

"Which one would you like to keep?" you ask.

Amit reads the list again, slowly. "I'll tell you tomorrow," he says, and smiles.

Each removed row is intrinsic load given to a team built for it. The extra "which vault?" question also disappears completely. The journey chart later in this chapter shows this as "ship premium features without card plumbing" (without the low-level card work).

> **Boundary check:** Team Topologies gives you words and rules of thumb, not an org design. It will not tell you who reports to whom, how to handle performance or pay, or how big a team should be in your situation. Those stay with Vikram and the VPs.

**Edge cases and exceptions:**

- **A team fits two types.** Payments core could be platform or complicated-subsystem. Choose the label that describes the *interaction* you want, then move on.
- **An enabling team that never leaves.** If architecture enablement is still "facilitating" Payments core after two quarters, it has become a dependency. Put an end date on every facilitating piece of work.
- **A measure of cognitive load.** There is no exact one. Ask teams to list what they own, and to rate how confident they are when they change each part. A long list of low-confidence items is your signal.

### Aligning NexaCorp's 22 teams to value streams

Here is the team map at the end of month 1, made simpler. There are 16 stream-aligned teams, 2 platform teams, 2 enabling teams and 2 complicated-subsystem teams. The main proposal is a new **Payments core** team. It owns *Payment processing* and *Collect payment* once, and offers them to both value streams as a service.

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

"Everybody will use Payments core," says Ritu. "So isn't it a platform team, like mine?"

"Would your team like to learn the card scheme rules?" you ask.

"No, thank you."

So Payments core gets its own box. Four choices in the picture are made on purpose:

- **Payments core is drawn as a complicated-subsystem team.** Card processing, card scheme rules and PCI DSS scope need deep specialist knowledge. You could also say it is a platform team. The interaction matters more than the label: X-as-a-Service, with a well-documented API. So the stream-aligned teams do not need to understand acquirer connections.
- **Premium billing and Payments core work closely for two quarters.** They are moving premium collection onto the shared capability, and that needs close work. This joint work has an end date. After that it becomes X-as-a-Service.
- **Architecture enablement helps, then leaves.** Your team helps Payments core set up its interface, ADRs and fitness functions (automated design checks). Then it steps back.
- **The PCI DSS scope gets smaller.** One token vault, owned by one team, means much less to audit. *Team Topologies* calls regulatory compliance a **fracture plane**: a natural place to split, or here to join, responsibilities. Sanjay is suddenly your strongest supporter.

The full map of all 22 teams is in the templates section.

> 🔗 **Deep dive:** A platform team owns things, and golden paths (the recommended easy way) keep cognitive load low. To learn more, see [Services · Principal interview · Q50 · platform team and golden paths](#services-interview-principal/h-q50-how-would-you-set-up-a-platform-team-and-golden-paths-for-40-engineers).
>
> The boundaries between Payments core and its users are bounded contexts with a context map. See [Design Patterns · Ch 2 · Pattern: Bounded contexts and context mapping](#dp-modular-monolith-ddd/h-pattern-bounded-contexts-and-context-mapping). For who may read whose data, see [Services · Ch 3 · Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door).

#### How the technical side carries this through

At the enterprise level, the decision is: *one capability, one owning team, one interface*. Building it is not your job. But you should know its shape, so you can ask good questions:

- An RFC and ADRs in [Chapter 3](#ea-adr-rfc) decide which codebase becomes the base. NexaCorp ends up joining everything onto `commerce-payments`, with Azure SQL as the system of record (the true copy of the data). The systems that call `payhub` move across.
- While users move across, the surviving payment service and the one being retired sit behind an **anti-corruption layer** (a translator). So neither model leaks into the other.
- `payhub`'s premium collection moves in slices with a **strangler fig** (replace the old system bit by bit). New policies go first, then renewals, then the back book (older existing policies).
- Payments core publishes events such as `PaymentCaptured` and `PaymentRefunded` with versioned schemas (data shapes) that other teams depend on.

> 🔗 **Deep dive:** The migration patterns are in [Design Patterns · Ch 6 · Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig) and [Design Patterns · Ch 6 · Pattern: Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer). Managing event schemas across many teams is in [Messaging · Principal interview · Q45 · governing schema evolution across forty teams](#messaging-interview-principal/h-q45-forty-teams-publish-events-how-do-you-govern-schema-evolution-so-nobody-breaks-anybody-at-2-am).

Here is how the change felt to Amit's team over the next quarter, from the retrospective (look-back meeting) notes.

```mermaid
journey
    title Premium billing team through the payments consolidation
    section Month 1
      Hear the board question about two services: 2: Amit, Team
      Feel blamed for building the second one: 1: Team
    section Month 2
      See the capability map show nobody owned payments: 4: Amit
      Agree the team owns too much: 4: Team
    section Months 3 to 4
      Collaborate with Payments core on migration: 3: Team, Payments core
      Hand over the token vault and PCI scope: 5: Team
    section Month 5
      Ship premium features without card plumbing: 5: Team
```

The low point is month 1, when the talk is about *who* built the wrong thing. It gets better in month 2, when the capability map changes the talk to *what nobody owned*. This move from blame to structure is one of the most valuable things a capability map does.

> **War story:** On the Friday of the meeting, Sandeep and Amit both left sure that the other team's service should be retired. By the next Wednesday, after one hour with the application-to-capability table, they were arguing about the *interface* of a shared service instead. The table did not answer the technical question. It changed which question they were arguing about.

> **Boundary check:** the team map is a proposal for leaders to decide on, not an architecture deliverable. The inverse Conway manoeuvre changes people's jobs. It needs volunteers, time and the leaders' names on it, as the war stories below show.

**Edge cases and exceptions:**

- **The shared capability has a busy season.** Payments core serves both value streams, so the renewal peak and the merchant peak can happen together. Give it its own capacity plan, not a part of two teams' plans.
- **One user team gets priority.** If Checkout's requests always beat Premium billing's, the old bad feeling returns. Publish Payments core's backlog (list of waiting work) and its rule for taking new work.

> **Mini-challenge:** six months after Payments core forms, Checkout and acceptance says Payments core is a bottleneck. Their feature requests wait three sprints. What are the two most likely causes, and what do you check first?

<details><summary>Answer</summary>

One cause: the X-as-a-Service interface is too narrow, so every new need becomes a request and not self-service. The other: Payments core is still in collaboration mode with Premium billing and has no time left.

Check the interaction modes first. If the two-quarter collaboration has gone on too long, end it. Then look at which requests could have been self-service with a better API or configuration. Spend there, not on more people.

</details>

## Boundaries, trade-offs and anti-patterns

A map is worth the work only when it helps a real decision.

**Think of it like this:** a road map is useful because it leaves things out. A map with every pebble helps nobody.

> [!TIP]
> Map the two top levels for the whole company. Go to the third level only where you need it.

### When to use capability maps and value streams

| Trigger | Typical size or stage | Use |
|---|---|---|
| A board or CEO question about technology spend | Any size with a board | L1 and L2 map plus a spend heatmap |
| Duplicate systems are found | Around 8 to 10 teams and up | L3 map in the affected area plus application mapping |
| Portfolio or yearly planning | Around 100 engineers and up, or several business lines | Capability-based planning with maturity gaps |
| A reorganisation or new team design | Around 6 teams and up | Value streams plus Team Topologies |
| Merger, acquisition or joining vendors | Any size | Capability map as the neutral comparison of two sets of systems |
| Cloud cost allocation (splitting the bill) | When the bill becomes a board topic | Capability and cost-centre tags |

### When NOT to use them, or to keep them very light

"I could map *Data and insight* down to L5," says Nisha. "It would be beautiful."

"Which decision is waiting for it?" you ask.

Nisha thinks. "None, this year."

Then L1 and L2 are enough. A beautiful map that nobody waits for is already the second row here:

| Situation | Why it hurts | Instead |
|---|---|---|
| A start-up of one or two teams | Everyone already knows what everyone does | A one-page list of what you do and who owns it |
| Mapping the whole company to L3 before using it | Months of work, out of date before it is finished | Map L1 and L2 everywhere, L3 only where a decision is needed |
| Using the map to approve single features | Turns a planning tool into a gate | Use ADRs and team ownership for feature decisions |
| A team is told to "align to the map" with no reason | Feels like bureaucracy (pointless process), and it is | Show the specific duplication, cost or risk first |
| Heatmaps with no scoring method | Colours become political weapons | Write the method down and agree it first |

### Hard boundaries and failure modes

| Failure mode | Symptom | Fix |
|---|---|---|
| **The org chart in disguise** | L1 capabilities match the VPs one for one | Test: would it survive a reorganisation? Remove who, how and where. |
| **The process map in disguise** | Capabilities are named as steps: "Send quote email" | Name abilities, not steps. Keep process in value stream stages. |
| **The 400-box map** | Every box goes to L5, nobody reads it | Stop at L3 by default. Go deeper only for a hot area. |
| **The map nobody updates** | Last changed in month 1 | Tie it to something live: tags, the service catalogue, quarterly planning. |
| **Reorganising from a slide** | Teams are redrawn without their leaders | Use the inverse Conway manoeuvre *with* the VPs, with evidence and a timeline. |
| **Collaboration forever** | Two teams are "working closely" for a year | Every collaboration has an end date and becomes X-as-a-Service. |
| **The platform nobody chose** | A platform team builds what it thinks is good | Treat the platform as a product. Measure who uses it, not that it exists. |
| **Every duplicate is evil** | Joining is forced where requirements really differ | Duplication on purpose is fine. Record it in an ADR. |

### How to choose

Use this rule:

> **Map L1 and L2 for the whole company, L3 only where a decision is waiting. Colour the map with one measure at a time. Change team boundaries only when the capability map, the cost and the cognitive load all point the same way.**

## Templates and artefacts

These filled templates give you a starting map, a heatmap, a value stream, a team map and a one-page summary.

### Template 1: the NexaCorp capability map, L1 to L3

Copy this as a starting point. The **Type** column is the core, supporting or generic classification. It drives build vs buy.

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

And here are the hot areas, *Payments acceptance* and *Money movement*, as a mindmap down to L3:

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

One row per L3 capability in the area you are studying. Fill it in with the teams, not for them.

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

**Formation:** Payments core is made from three engineers from team 8 and three from team 4, plus one new hire. It owns the surviving token vault and the PCI DSS scope for card processing.

### Template 5: the capability one-pager

One page for each capability under discussion. This is what you send to an executive or attach to a funding request.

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

> **Mini-challenge:** Divya reads the one-pager and asks, "Why is Collect payment *supporting* and not *core*? Payments are our business." What do you say?

<details><summary>Answer</summary>

Payments are our business. *Payment processing*, *Payment methods* and *Disburse funds* are core, because merchants choose us for fast, reliable card acceptance and next-day payouts.

*Collect payment* is about taking money **we are owed**, mostly premiums. Customers do not choose NexaCorp because we collect their insurance premium very well. But they would leave if we did it badly.

So it is supporting: it must be reliable and cheap, not special. The classification changes how we invest: in reliability and cost, not in new features.

</details>

## The Microsoft and Azure ecosystem

A capability map that only lives in slides dies within a quarter. The trick is to connect it to the systems people already use every day, so it stays true. Here is how NexaCorp does that on Azure.

### The EA metamodel: what connects to what

Before you choose tools, decide what you are modelling and how the parts relate. This is NexaCorp's starting **metamodel** (the list of thing types and their links). It is small on purpose: the five entity types from Chapter 1, plus the links to Azure.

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

The last few links are what make it useful: **capability, application and team are tags on Azure resources**. That is how a box on a map becomes a number in Seema's spreadsheet.

### SAP LeanIX and Ardoq: EA repositories for capabilities

Special EA tools such as **SAP LeanIX** and **Ardoq** are built to hold exactly this metamodel. It covers capabilities, applications, data objects, teams and their links, with lifecycle data and heatmap-style reports. In general, both let you:

- model a capability map with several levels and link applications to it;
- record application lifecycle, ownership and technical health, and produce heatmaps;
- import lists from other systems. These may include cloud resources and SaaS management tools, depending on the connections available;
- share views with people who are not architects.

Features, connections and licences change often. So check each vendor's current documentation before you choose, and run a short trial with your own capability map.

"Shall we buy one of these now?" asks Vikram.

"Not yet," you say. "We start in a spreadsheet. When the board has understood the map, we move it into a tool. That's quarter 2."

Whatever you choose, make sure the **capability IDs** in the tool are the same IDs used in Azure tags, so the two can be joined.

### Tagging Azure resources by capability and cost centre

"Why can't you simply tell me what *Collect payment* costs?" asks Seema.

"Because Azure knows a resource group, but not what it's good for," says Ritu. "Somebody has to write it on the label."

You need three labels, called tags, on every resource group, and the resources inside inherit them:

| Tag | Example value | Source of truth |
|---|---|---|
| `capability` | `6.1-collect-payment` | The capability map (L2 ID plus a short name) |
| `cost-centre` | `CC-2140` | Finance |
| `owner-team` | `premium-billing` | The team catalogue and Microsoft Entra group |

Where possible, one resource group maps to one application and one capability. Shared resources, such as an AKS cluster used by many teams, get `capability: shared-platform`. They are split later with cost allocation rules.

**Enforcing tags with Azure Policy.** Here is a custom policy. It requires the `capability` and `cost-centre` tags on resource groups, and checks the capability value against the official list. Start it in `Audit` (report only). Change to `Deny` (block) after teams have had time to fix their resource groups.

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

Use it together with Azure's built-in **inherit a tag from the resource group** policy definitions. These use the `modify` effect, so resources get their resource group's tags automatically. Check the exact built-in names in the Azure Policy built-in list.

Assign both in an initiative (a group of policies) at the top of the management group hierarchy. Then every landing zone gets them, including the shadow (unofficial) subscriptions you brought in during Chapter 1.

To find what still has no tag, a quick Azure Resource Graph query does the job:

```kusto
resourcecontainers
| where type == "microsoft.resources/subscriptions/resourcegroups"
| where isempty(tostring(tags['capability'])) or isempty(tostring(tags['cost-centre']))
| project subscriptionId, resourceGroup, tags
| order by subscriptionId asc
```

> **Watch out!** The `allowedCapabilities` list is where EA meets automation. If people keep it by hand in two places, the two copies will differ. Export it from the capability map, through a pipeline, into the policy assignment parameter. When a capability is renamed, the map changes and the policy follows.

> **Boundary check:** tags share out cost. They do not create it or explain it. A resource group tagged `6.1-collect-payment` tells you where money goes, not whether it is well spent. And tags only cover Azure. Finance must map SaaS invoices, such as NotifyHub's, to the same capability IDs.

**Edge cases and exceptions:**

- **A resource moves between resource groups.** If its tags change to the new group's tags, its cost history splits across two capabilities. Record moves in the change log. Do not compare months before and after the move without adjusting.
- **One resource really serves two capabilities.** Tag it to the main one, or to `shared-platform` with a cost allocation rule. Never put two values in one tag, because reports cannot split them.
- **Tags added later.** Before you promise Seema a clean history, check the current Cost Management docs for how far back tag inheritance applies to usage records.

### Cost Management views by capability

When the tags are in place, **Azure Cost Management** can group spend by the `capability` tag. NexaCorp sets up:

- a **saved cost analysis view** grouped by `capability`, shared with Finance and the VPs;
- **cost allocation rules** that split shared costs across capabilities by an agreed share. Examples are the AKS cluster and the central Log Analytics workspace;
- Cost Management's **tag inheritance** setting, which applies subscription and resource group tags to usage records. Check the current docs for how it works together with policy-based inheritance;
- **budgets and alerts** per capability for the most expensive ones, starting with *Payment processing*;
- **exports in FOCUS format** (a standard cost data format) into a FinOps hub from the Microsoft FinOps toolkit. Then capability spend can be joined with business numbers such as payments processed. That is Chapter 6.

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

> 🔗 **Deep dive:** Giving each team its own subscription under management groups makes capability tagging much easier. This is discussed in [Services · Principal interview · Q54 · thirty teams want their own subscriptions](#services-interview-principal/h-q54-thirty-teams-each-want-their-own-azure-subscriptions-how-do-you-govern-that-without-slowing-them-down).

### Azure Boards area paths per value stream

Capabilities explain *what* you invest in. **Azure Boards** is where the investment becomes work. NexaCorp sets up its portfolio project like this:

- **Area paths per value stream, then per team**: `NexaCorp\Get paid\Checkout and acceptance`, `NexaCorp\Get covered\Premium billing`, `NexaCorp\Shared\Payments core`.
- **A custom field on epics (large pieces of work) for the capability ID**, such as `6.1`. Then you can search for "everything we are spending on Collect payment this quarter" across value streams.
- **Iteration paths by quarter**, matching the capability-based planning cycle.
- **Delivery Plans** to show the payments consolidation across the four teams involved.

If your teams work in GitHub, the same idea works with **GitHub Projects**. Use a custom single-select field for value stream and a text field for capability ID. Save views for each value stream. NexaCorp uses Azure Boards for the portfolio and GitHub for code and ADRs. Work item references in pull requests link the two.

> **Try this Monday:** Add a `capability` field to your epic template and fill it in for this quarter's epics. In one hour you will see which capabilities get the most investment, and whether that matches the strategy. It usually does not.

## War stories

Three good ideas that went wrong. In each story, ask yourself who should have been asked earlier.

> [!IMPORTANT]
> Test your map by asking if it survives a reorganisation. If not, it shows teams, not capabilities.

> **War story: the map that was really an org chart.** NexaCorp's first try at a capability map was drawn by the old EA team two years earlier. It had six L1 boxes: Commerce, Insurance, Platform, Data, Finance and People. These were the six VPs' organisations. When Commerce took over partner sales in a reorganisation, the map was wrong immediately and nobody updated it. **Lesson:** the test for a capability map is whether it stays the same after a reorganisation. If your L1s are named after departments, start again from what the business *does*.

> **War story: the heatmap that started a war.** In month 2, you send round a technical health heatmap with *Claims assessment* coloured red. The VP who owns it hears about it from a colleague before he hears it from you. He arrives in Vikram's office very angry. The score was fair, but the method had never been agreed and he had never seen it. **Lesson:** heatmaps are political. Agree the scoring method with every capability owner first. Show each owner their own colours privately before anyone else sees them. Present red as "where we should invest", not "who failed".

> **War story: the inverse Conway manoeuvre that skipped the people.** You once worked with another company. There, an architecture team redrew 12 teams around a beautiful new set of bounded contexts in a slide deck. Leadership approved it in one meeting.
>
> Six engineers left in the next quarter. Two of them were among only three people who understood the settlement engine. On paper the new team boundaries were right. But nobody had thought about the cognitive load of the moved engineers, and nobody had asked them.
>
> **Lesson:** the inverse Conway manoeuvre is a *change management* task (helping people through change), not a drawing task. NexaCorp's Payments core is made of volunteers, with a two-quarter collaboration period. Amit and Sandeep present the plan together.

## Interview corner

Try Q2 first, aloud, and count your technical words. The best result is zero.

**Q1. What is a business capability, and how is it different from a process or an application?**

A capability is *what* the business does, such as "Collect payment". It does not say how, who or where. A process is *how* it is done: a list of steps.

An application is *one implementation* that supports one or more capabilities. Capabilities stay stable through reorganisations and moves to new platforms. So they are the right layer to map spend, applications and teams onto. There is more in the [Tier 1 interview bank](#ea-interview-tier1).

**Q2. How would you explain to a CEO why there are two payment services?**

I would explain it in capability words, without technology names. Two products both need to take money. Nobody was made responsible for taking money, so each team built its own.

Then I would give the impact in money, risk and speed: about double the running cost, double the card-security audit work, and every new payment method built twice. Then the link to strategy, the plan and an honest way to measure savings.

I would support it with an application-to-capability table and a spend heatmap, but the CEO only needs the paragraph.

**Q3. What is the difference between a capability map and a value stream, and why do you need both?**

The capability map is the parts list: what the business can do. A value stream shows how those parts line up, stage by stage, to give a result to a stakeholder. You need both, because duplication and investment gaps often appear where one capability serves several value streams owned by different leaders.

The map shows *what*. The value stream shows *for whom* and *in what order*.

**Q4. Explain Conway's law and the inverse Conway manoeuvre with an example.**

Conway's law says systems copy the communication structure of the organisation that builds them. NexaCorp's Commerce and insurance engineering groups rarely talked. So they built two payment services that share nothing.

The inverse Conway manoeuvre designs the team structure you want first. Here that is one Payments core team that offers payment processing as a service to both value streams, so the architecture follows. You must do it with the leaders and engineers involved, not draw it on a slide. See [Tier 2](#ea-interview-tier2) for the modernisation view.

**Q5. How do you tie a capability map to cloud cost?**

- Tag every resource group with a capability ID, cost centre and owning team.
- Enforce the tags with Azure Policy. Start with audit, then move to deny.
- Inherit tags onto resources.
- Share out the costs of the shared platform with cost allocation rules.
- Group spend by the capability tag in Cost Management.
- Export it, ideally in FOCUS format, and join it with business numbers.

The capability IDs in the policy should be exported from the capability map, so they never drift apart.

## Check your understanding

1. **"Sandeep's team" and "Payments Service" both fail as capability names. Why?**

<details><summary>Answer</summary>

One is a *who* (a team) and one is a *how* (an application). A capability names what the business does, so it survives reorganisations and moves to new platforms.

</details>

2. **Where is duplication most likely to hide?**

<details><summary>Answer</summary>

Where one capability serves two value streams owned by different leaders. For example, *Collect payment* served both *Get covered* and *Get paid*.

</details>

3. **What happens if you send round a heatmap before agreeing its scoring method?**

<details><summary>Answer</summary>

The first owner who sees red questions the method, and they are right to. The talk then becomes about blame, not investment, as in the *Claims assessment* war story.

</details>

4. **Two teams own two payment services. Will a consolidation project with a shared board produce one service?**

<details><summary>Answer</summary>

Not for long. Conway's law brings the old structure back unless one team owns the shared capability. That is the inverse Conway manoeuvre behind Payments core.

</details>

5. **Which would you build first for Seema: the spend heatmap or the tagging policy?**

<details><summary>Answer</summary>

The tagging policy. Without `capability` and `cost-centre` tags, a third of resources cannot be placed. So a spend heatmap would be guesswork.

</details>

## Key takeaways

- **A capability is what the business does**, not how, who or where. That is why it survives reorganisations and makes a good translation layer.
- **Three levels are enough.** L1 for the board, L2 for planning, L3 where you map applications and teams.
- **Value streams run across capabilities.** Duplication hides where one capability serves two value streams with two different owners.
- **Heatmaps turn technical facts into business decisions.** Colour by one measure at a time, and agree the scoring method first.
- **Capability-based planning pays for gaps, not projects.** Link every investment to a strategic goal and a capability.
- **You cannot switch off Conway's law.** If you want one payments platform, you need one team that owns it.
- **Team Topologies gives the words**: four team types, three interaction modes and cognitive load as the limit.
- **Connect the map to Azure.** Capability tags enforced by policy are what turn a diagram into Seema's numbers.

## Next steps

- [Chapter 3 · Architecture decision records and RFC culture](#ea-adr-rfc)
- [Chapter 4 · Build vs buy vs open source](#ea-build-buy)

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022), including the Series Guides on business architecture, business capabilities and value streams.
- Business Architecture Guild, *A Guide to the Business Architecture Body of Knowledge* (BIZBOK Guide), on capabilities and value streams; check the current edition.
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019), and teamtopologies.com.
- Melvin E. Conway, "How Do Committees Invent?", *Datamation* (1968).
- Eric Evans, *Domain-Driven Design* (Addison-Wesley, 2003), on core, supporting and generic subdomains.
- Karen Martin and Mike Osterling, *Value Stream Mapping* (McGraw-Hill, 2013), on lead time and percent complete and accurate.
- Simon Wardley, Wardley Maps, on how things change from genesis (brand new) to commodity.
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018), and dora.dev.
- Thoughtworks Technology Radar, thoughtworks.com/radar, including the inverse Conway manoeuvre.
- FinOps Foundation, finops.org, and the FOCUS specification.
- Microsoft Learn: Azure Policy tag definitions and effects; Azure Resource Graph. Azure Cost Management cost allocation and tag inheritance; Microsoft FinOps toolkit and FinOps hubs. Azure Boards area paths and Delivery Plans; Cloud Adoption Framework guidance on tagging and landing zones.
- SAP LeanIX and Ardoq product documentation (check current features).
