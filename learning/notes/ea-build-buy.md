---
title: Chapter 4 · Build vs buy vs open source
track: Enterprise Architecture
date: 2026-12-02
summary: Two teams want to build their own notification and auth engines while two vendors promise magic; learn to separate core from context, read the Wardley evolution axis, model five-year TCO in pounds, judge open source honestly, price lock-in, and run a weighted decision matrix whose weights are agreed before anyone scores.
---

It's 08:41 on a Monday, on a train. Two messages wait on your laptop, sent nineteen minutes apart. Each team wants to build something that other companies already sell, and each has a good reason. After this chapter, you can compare building, buying and renting in one fair way, and count the whole bill before anybody signs.

## Learning objectives

After reading this page, you'll be able to:

- Separate what makes your company special from what it only needs.
- Compare building, buying, renting and composing.
- Work out the five-year total cost of an option.
- Judge the risks of open source and lock-in.
- Score options fairly with weights agreed first.

## In short

NexaCorp can get every capability it needs in several ways: **build** it, **buy** it, **rent** it, or **compose** it from open source and other parts. The question is never just "which is cheaper this year". It is "where should NexaCorp spend its limited engineering time for the next five years?"

- **Core vs context.** Build only what makes customers choose NexaCorp over a competitor. Everything else is context: it must work, but nobody buys insurance from you because you made your login page yourself.
- **Evolution.** Over time, capabilities move from new to common. Build what is still very new or custom. Buy what has become a product. Rent what has become a utility (like electricity).
- **Total cost of ownership (TCO).** The licence or the first build sprint is only the small visible part. Model five years: people, running, security, on-call, integration, changes and leaving.
- **Open source** is "free as in puppy". It is free to get and costly to look after. Check the health of the community, the licence risk, and who you will call at 3 a.m.
- **Lock-in (being hard to leave) is a price, not a sin.** Pay it on purpose and write down how you would leave. Add extra layers only where they are worth their cost.
- **Decide with a weighted matrix** (a scoring table), but agree the weights *before* anyone scores. Then run a sensitivity analysis to find the points where the answer would change.

In this chapter, NexaCorp's result is to **say no** to both home-made engines. Customer identity (login) stays **bought**: AuthPilot is already licensed for the SMB app and is extended to every customer login. Notifications are **bought** too (NotifyHub), behind a **thin layer that NexaCorp owns**.

That layer keeps consent records and proof of delivery inside the company. Every one of these decisions comes with a written exit plan.

## Words you need

| Word | Simple meaning |
|---|---|
| Core | What makes customers choose you |
| Context | Needed, but not why customers choose you |
| Compose | A small layer of your own on top of bought or rented parts |
| Commodity | A standard thing that anyone can get cheaply |
| TCO | Every cost over the whole life of a choice |
| Opportunity cost | What you could have done instead |
| Lock-in | How hard and costly it is to leave |
| Exit plan | Written steps for leaving a vendor |
| Open source | Code that anyone may read and use, under a licence |
| SaaS | Software you pay to use online |
| Identity | Who a user is, and how they log in |
| Weighted matrix | Options scored on criteria that have different importance |
| Sensitivity analysis | Changing the numbers to see if the answer changes |
| DPA | Data processing agreement: the contract about personal data |

## The organisational crisis

Two proposals arrive on the same morning, and vendors are already giving demos. Someone has to decide how to decide.

### Month 3, Monday: two proposals before nine o'clock

You have been NexaCorp's principal architect for nine weeks. The ADR repository from [Chapter 3](#ea-adr-rfc) is live, and people are starting to use it. At 08:41 on Monday you open your laptop on the train and find two new pull requests, opened nineteen minutes apart.

Together they ask for ten engineers for at least two quarters. That is nearly 4% of NexaCorp's 260 engineers, working on problems that other companies already sell solutions for.

The first comes from Sandeep's Commerce group. Its title is **"RFC-014: NexaNotify, a unified notification engine"** (one engine for all messages). Commerce sends payment receipts, failed-payment warnings, policy documents and renewal reminders.

Today these go out through NotifyHub, the notifications SaaS that the customer communications team already pays for, *plus* three in-house senders. One of them is Commerce's own `payment-notifications` service. Chapter 2's heatmap marked this duplication "retire in-house, use NotifyHub".

Commerce disagrees: NotifyHub "can't do what we need". So the RFC proposes replacing everything with a new service, built by four engineers over two quarters, with:

- its own template language;
- a preference centre (where customers choose what they receive);
- retry logic;
- SMS and push adapters (connectors);
- an admin screen.

The second comes from Amit's team. Its title is **"RFC-015: NexaAuth, our own identity service"**. Amit's team is still hurt by the payment-service duplication from Chapter 2, where their service is the one that will probably go. They want to own something properly, and they have found a real problem: NexaCorp has three login systems:

- the SMB customer app, on AuthPilot, an identity SaaS that the SMB product team licensed two years ago;
- the broker portal, with a home-made login;
- an old session-cookie login inside LedgerOne.

The RFC proposes six engineers for "two quarters, maybe three". They would build their own OAuth 2.0 and OpenID Connect (standard login methods) server to replace all three, "so we control the customer experience end to end".

Arjun, the senior engineer you mentor, has already commented on RFC-015:

> "Auth is just JWTs and a users table. I could build the core in a fortnight. Every vendor we've used has been slow, expensive and wrong."

(A JWT is a signed login token. A fortnight is two weeks.)

### Thursday: the vendor demos

Divya, VP Product, has been talking to the two current vendors about their enterprise (large company) plans. She books two demos in the boardroom.

**NotifyHub** shows first. A very smooth sales engineer creates a campaign on several channels in four minutes:

- email, SMS, push and WhatsApp;
- with a drag-and-drop template editor;
- and a dashboard with delivery rates.

"Move everything onto our enterprise tier and you're live in two weeks," he says. "Most customers never write a line of code."

**AuthPilot** comes next. Its enterprise plan offers login without passwords, social sign-in, bot protection and step-up authentication (an extra check) for payments. It also offers a "fully white-labelled" login page (with your own brand) for every app. "Your developers will never think about identity again."

Divya is delighted. "That's what I want. Speed. Why would we spend a year building what these people already sell us?"

Sanjay, the CISO (head of security), is not delighted. Individual teams signed today's contracts, and nobody did a proper security review of either vendor. Afterwards, in the corridor, he asks you some hard questions:

- "Where does AuthPilot store our customers' credentials (passwords and login secrets)?"
- "Who are its sub-processors (other companies that handle the data)?"
- "What happens to our PCI DSS scope if step-up authentication for card payments runs through a third party?"
- "And has anyone read NotifyHub's data processing agreement? Policy documents contain personal data. Some contain health data for the income-protection product."

On Friday, Seema, the CFO, sends you one line: "I have two RFCs asking for ten engineers and two vendors asking for bigger contracts for several years. Which one is cheaper?"

### Why this one is yours

Vikram, the CTO, forwards Seema's email with a note:

> "Don't decide for them. Give them a way to decide that they'll use again without you. And please don't produce another 40-page document."

That note is the task for this chapter. Teams at NexaCorp have plenty of opinions about build vs buy. What they lack is a **shared way to decide that they can repeat**. It must:

- separate what makes NexaCorp special from what only has to work;
- count the whole cost, not only the cost you can see;
- judge open source and SaaS with the same honesty;
- make lock-in a clear choice with a price;
- produce a decision that the people who lose the argument can still respect.

Here is how the two decisions were *about* to be made, with no method:

```mermaid
flowchart LR
  subgraph today["How sourcing decisions happened before month 3"]
    A["A team feels pain"] --> B{"Who shouts first?"}
    B -->|"Engineers"| C["RFC to build<br/>a custom engine"]
    B -->|"Product"| D["Vendor demo<br/>and a quick contract"]
    B -->|"Nobody"| E["Shadow IT<br/>on a credit card"]
    C --> F["Year 2 maintenance<br/>nobody budgeted"]
    D --> G["Customised until<br/>upgrades break"]
    E --> H["Security finds it<br/>during an audit"]
  end
  F --> I["Seema asks<br/>why costs keep rising"]
  G --> I
  H --> I
```

> **Aha!** All three paths in that diagram end in the same place: a cost nobody planned for. The method you are about to build does not prefer building or buying. It prefers *seeing the whole bill before you agree to it*.

> **Mini-challenge:** before you read on, sort the two RFCs and the two demos with one question. Which of them is about something a NexaCorp customer would really notice if it were done brilliantly and not just well?

<details><summary>Answer</summary>

Almost none of it. A customer notices if login fails or a renewal notice never arrives. But nobody renews their insurance because the login page was built by hand, or because the receipt email used a home-made template engine.

There is one exception inside notifications: proof that regulated documents were delivered matters to NexaCorp's regulator and, through them, to customers. The rest of the chapter turns that idea into a method.

</details>

## The framework in plain English

Three questions do most of the work. Do customers choose us for it? Can everybody buy it by now? And what will it cost in year four?

### Core vs context: you cook the food, you rent the electricity

**In plain English:** use your own engineers' creative work only on the things that make customers pick you. Everything else still has to work. But get it from someone for whom it *is* the main job.

**The everyday analogy:** a good restaurant **cooks its own food**. That is why people come. It does not make its own electricity, weave its own napkins or write its own card-payment software. Those things must work perfectly, since a power cut closes the restaurant. But no diner has ever chosen a restaurant for its excellent electricity. But a restaurant's menu changes slowly, and a company's core moves. Yesterday's secret recipe can become something every competitor just buys.

Geoffrey Moore gave this idea its business words in *Dealing with Darwin* (2005):

- **Core** is whatever makes you different to customers, the thing that wins deals. Do it better than anyone else.
- **Context** is everything else. Do it well enough, cheaply, and with as little management attention as possible.

Moore adds a second question: **is it mission-critical or not** (can the business run without it)? Some context is critical: if identity goes down, NexaCorp is down. Being critical does not make a capability core.

"But login is critical," says Amit. "If it's down, we're down. So we must build it."

"Electricity is critical too," you say. "Where's our power station?"

It is the most common mistake in build-vs-buy arguments. Login is critical, so you must **get it from someone who treats it as their core**.

> **Aha!** Identity is AuthPilot's core and Microsoft's core. It is NexaCorp's context. When you buy identity, you hire a whole company whose survival depends on getting identity right. When you build it, you ask six engineers to do it better than those companies, as a side job.

Here is NexaCorp's first rough core and context map. It came from a ninety-minute workshop with Divya, Sandeep and Nisha (Head of Data), based on the capability map from [Chapter 2](#ea-capabilities):

```mermaid
mindmap
  root((NexaCorp core vs context))
    Core, differentiating
      SMB risk scoring and pricing
      Embedded insurance at checkout
      Instant claims triage for small firms
      Payments plus insurance in one flow
    Context, mission-critical
      Customer identity and login
      Notifications and documents delivery
      Payments ledger and reconciliation
      Fraud signals from card networks
    Context, supporting
      HR and payroll
      Expense management
      Marketing email campaigns
      Internal wiki and chat
```

Two things on this map surprised people.

1. **Notifications landed in mission-critical context, not core.** But one *part* of notifications is close to core. This is the regulated audit trail (record). It proves a customer received their policy documents and renewal notices. Whoever delivers the messages, NexaCorp must own that proof. You will see that split again soon.
2. **The payments ledger landed in context, not core.** NexaCorp is different because of the *combined* payments-plus-insurance flow, not because of bookkeeping. This changed the Chapter 2 argument about the two payment services: neither team was building something that customers choose NexaCorp for.

> **Watch out!** Core vs context is not a judgement of people. Engineers who work on context are not doing less important work. The aim is to point the *custom-building* effort, the rarest thing you have, at core. Context still needs excellent engineers to connect, run and secure what you buy.

**Worked example: is fraud screening core?** In the workshop Nisha asked where "fraud signals" belonged, and the room was divided. You asked three questions on the whiteboard:

| Test | Answer for fraud signals | Points to |
|---|---|---|
| Would a customer choose NexaCorp because of it? | Not directly; they would notice only if it blocked a good payment | Context |
| Do we hold data that no vendor has? | Yes: how small firms behave in both payments and insurance | Core-ish |
| If a rival bought the same tool, would we lose an advantage? | The card-network signals, no. Our own SMB patterns on top, yes | Split |

The answer had the same shape as notifications: **buy** the card-network signals, and **own** the small-business rules that use NexaCorp's special data. That is why "Fraud signals" sits just above the middle of the sourcing map below.

> **Boundary check:** core vs context tells you where to point *custom-building* effort, not what to ignore. It is a judgement at one moment, made with Product and Sales. It does not decide *how* to get context: for that you need evolution, TCO and lock-in, which come next. And "mission-critical" never turns context into core.

**Edge cases and exceptions:**

- **Every team says its area is core.** Ask for customer evidence: a lost deal, a won deal, a review. If Sales cannot name a customer who chose NexaCorp for it, it is context.
- **Context with a legal twist.** The notification audit trail is context to customers but a legal duty to the regulator. Own the proof even when you buy the delivery.
- **Core that nobody is good at yet.** If NexaCorp has no engineers who can build risk pricing well, "build" means hire or partner first. Calling it core does not create the skills.

### Wardley intuition: everything drifts from left to right

**In plain English:** every capability starts rare and strange and slowly becomes ordinary and cheap. How you get it should match where it is on that journey: build the new things, buy the established ones, rent the boring ones.

**The everyday analogy:** satellite navigation. Twenty-five years ago it was an expensive box you bought for the car. Then it became a product built into the dashboard, then a free app on every phone. Nobody today would hire engineers to build their own maps with turn-by-turn directions for a delivery van. But sat-nav changed in public, where everyone could see it. Inside a company you have to *look* for the change, because teams who built something rarely announce that it is now a commodity.

Simon Wardley's mapping adds what core vs context lacks: **time**. Every capability moves through four stages:

| Stage | What it feels like | Example in 2026 | Sensible sourcing |
|---|---|---|---|
| **Genesis** | New, uncertain, few people understand it, the rules change every month | NexaCorp's AI-assisted claims triage for very small businesses | **Build**, in small experiments, and expect some waste |
| **Custom-built** | A few organisations have it, each built differently, and it gives an advantage | SMB risk pricing from payments data | **Build** and own, or partner closely |
| **Product (+rental)** | Several vendors sell it, features become alike, and comparison sites exist | Customer identity, notification platforms, claims platforms | **Buy** a product and configure it, do not rebuild it |
| **Commodity (+utility)** | Standard, paid by use, boring, and you notice it only when it breaks | Compute, storage, email and SMS delivery, DNS | **Rent** as a utility and pay per use |

The idea is simple: **match how you get a capability to how mature it is.** Building a commodity wastes money: it is like making your own electricity. Buying a genesis capability does not work either.

No product exists yet, so you end up paying a vendor to do your research, and they keep the IP (ownership of the ideas).

```mermaid
flowchart LR
  G["Genesis<br/>novel and uncertain"] --> C["Custom-built<br/>few have it"]
  C --> P["Product<br/>many vendors sell it"]
  P --> U["Commodity<br/>metered utility"]
  G -.->|"source by"| G1["Build small<br/>experiments"]
  C -.->|"source by"| C1["Build and own<br/>or partner"]
  P -.->|"source by"| P1["Buy and configure<br/>do not rebuild"]
  U -.->|"source by"| U1["Rent and pay<br/>per use"]
```

Now join the two ideas. Put **evolution** on one axis and **core vs context** on the other. You get the picture you will draw on every whiteboard for the rest of the year:

```mermaid
quadrantChart
  title NexaCorp sourcing map, month 3
  x-axis Genesis and custom --> Product and commodity
  y-axis Context --> Core differentiator
  quadrant-1 Buy the product, differentiate on top
  quadrant-2 Build and own
  quadrant-3 Partner, wait or experiment
  quadrant-4 Rent as a utility
  SMB risk pricing: [0.2, 0.9]
  Embedded insurance checkout: [0.3, 0.85]
  AI claims triage: [0.08, 0.72]
  Payments ledger: [0.62, 0.45]
  Notification audit trail: [0.4, 0.55]
  Customer identity: [0.72, 0.3]
  Notification delivery: [0.85, 0.2]
  Email and SMS channels: [0.93, 0.1]
  Compute and storage: [0.96, 0.06]
  HR and payroll: [0.8, 0.12]
  Fraud signals: [0.5, 0.62]
```

Read the four boxes like this:

- **Top left, build and own.** This is NexaCorp's risk pricing and embedded checkout. This is where Sandeep's and Amit's engineers *should* use their creativity.
- **Top right, buy the product and add your own difference on top.** The capability has become a product, but how you *use* it is special. An example is a bought claims platform with NexaCorp's own triage (sorting) rules on top.
- **Bottom right, rent.** Email delivery, SMS, compute. Nobody should be writing an email server in 2026.
- **Bottom left, partner, wait or experiment.** New but not a point of difference. Usually the right move is to wait for the market to make a product.

> **Aha!** Notifications split in two on the map. *Delivery* (sending an email or SMS) is a commodity. The *regulated audit trail* sits near the middle. It proves that a customer got the right document at the right time, under the right rules. That split is the start of the decision later in this chapter: buy the delivery, own the proof.

> **Watch out!** A Wardley map is a thinking tool, not a measurement. Two clever people will put "payments ledger" in different places, and the argument between them is the valuable part. If someone shows a map as fact with two decimal places, they have missed the point. The positions above are judgements from the workshop.

**Worked example: notifications, then and now.** In the early 2000s, sending a text message from software was custom work: contracts with phone companies, gateways and hand-made retries. By the 2010s it was a product from several vendors.

Today it is a metered (paid by use) utility that you call with an API key. NexaCorp's three in-house senders were built as if it were still 2005. Putting them on the map makes the decision feel obvious and not political.

Commerce was not wrong to need notifications. They were only wrong about which stage notifications had reached.

> **Boundary check:** evolution stages are judgements, not measurements. They describe the market, not how mature your company is. A capability can be a commodity in the market and still be genesis *for you* if nobody at NexaCorp has used it. That is a cost of learning, not a reason to build.

**Edge cases and exceptions:**

- **A law holds a capability in place.** Rules can stop a market maturing in one country, for example where SMS sender registration is different. Check the stage for each region before you assume a utility exists everywhere.
- **The product market collapses.** Vendors merge or leave, and a "product" becomes hard to find again for a while. Keep a second-source option (a backup supplier) for mission-critical context, as the exit plans later in this chapter do.
- **Something you built becomes a product in the market.** That is the signal to look at the build again, not a failure. Add "check the market" to the tech radar review of every home-made platform ([Chapter 5](#ea-tech-strategy)).

### Build, buy, rent, and the fourth verb: compose

**In plain English:** there are four ways to get a capability, not two. You can make it, license a product, pay per use for a utility, or put a small piece of your own on top of bought or rented parts.

**The everyday analogy:** dinner. You can cook from the beginning (build), or buy a ready meal and heat it (buy). You can order a takeaway that arrives hot (rent). Or you can buy a meal kit with the hard parts done, and add your own sauce (compose). The meal kit is how most busy homes eat well.

But a bad dinner is forgotten by Tuesday. A bad compose decision leaves you owning a "thin" layer that keeps getting thicker.

Most build-vs-buy arguments offer two options, which is one too few. In practice there are four:

| Verb | What it means | NexaCorp example | You own |
|---|---|---|---|
| **Build** | Your engineers write and run it | Risk pricing engine | Everything: code, running, security, roadmap |
| **Buy** | License a product, configure it, run it or have it hosted | ClaimFlow claims platform | Configuration, integration, data and the contract |
| **Rent** | Use a metered utility or managed service | An SMS service that you pay per message | The usage, and your side of the API |
| **Compose** | Build a thin layer that makes you different, on top of bought or rented parts | A NexaCorp adapter, consent store and delivery-evidence store in front of NotifyHub | The thin layer and the seams (joins) |

**Compose** is where most mature companies end up for mission-critical context. You own the *thin* part that holds your rules, such as legal proof, consent and routing. You buy or rent the *thick* part, such as delivery, templates, links with phone companies and deliverability (getting messages to arrive).

The skill is keeping the thin part thin. For example, the consent records belong there. A template editor with drag and drop does not. Notice that "buy" and "compose" are not rivals: most good purchases are composed, with a small owned layer at the join.

> 🔗 **Deep dive:** The same build-vs-buy question for messaging and workflow engines is worked through in [Services · Interview · Principal · Q42 Build vs buy](#services-interview-principal/h-q42-build-vs-buy-should-swiftbite-build-its-own-messaging-workflow-or-orchestration-platform). Messaging's outbox chapter shows the compose habit with libraries, in [Messaging · Ch 3 · Buy, do not build? The library options](#messaging-outbox/h-9-buy-do-not-build-the-library-options).

**Worked example: one capability, four verbs.** Here is how the parts of NexaCorp's customer messaging sort after the decision:

| Part | Verb | Why |
|---|---|---|
| Main store of consent and preferences | Build (thin) | NexaCorp's rules and legal basis; nobody else can own them |
| Delivery evidence store | Build (thin) | The regulator asks NexaCorp, not the vendor |
| Templates, campaign tools, deliverability | Buy (NotifyHub) | A mature product; years of knowledge about phone companies |
| Email and SMS sending on the exit path | Rent (Azure Communication Services) | A metered utility |
| The whole capability | Compose | Thin owned layer, thick bought and rented parts |

> **Update, December 2026:** Microsoft is retiring Azure Communication Services. Email and SMS end on 30 September 2028. So NexaCorp now has to choose a new exit path. Only one small adapter changes, because the thin layer hides the provider. That's a good test of this design. Read [how to send email, SMS and push messages](#azs-integration/h-sending-email-sms-and-push-messages).

> **Boundary check:** compose only works while the owned layer stays thin. The day it grows its own template language or retry engine, you have built NexaNotify by the back door. Set a size limit for the thin layer (for example, "one team, under a tenth of its time", illustrative) and check it every year.

**Edge cases and exceptions:**

- **The seam leaks.** If callers start using vendor-only features through the adapter, the adapter becomes a copy of the vendor's API. Add features to NexaCorp's contract (its own API) only when two or more callers need them.
- **Rent with no exit.** A managed service with its own private API is rented *and* locked in. Treat it like a purchase when you think about lock-in.

### TCO: the iceberg under the price tag

Seema asked "which one is cheaper?". The honest answer is that nobody at NexaCorp had ever counted the whole cost of *either* option. Total cost of ownership is the **full cost of a choice across its real life**, usually three to five years.

Under each option there is a large hidden part, like an iceberg under water.

**Building costs you:**

- **People.** This is the build team, then the team that maintains it for ever. Use fully loaded cost (everything a person costs): salary, employer taxes, pension, equipment and management.
- **Opportunity cost.** What those engineers would have built instead. It is usually the biggest number, and it never appears on a bill.
- **Running.** Compute, storage, databases, logs, Key Vault, backups and test environments.
- **Security.** Threat modelling (thinking how it could be attacked), attack tests, updating libraries, changing secrets, handling incidents, and evidence for SOC 2 and PCI DSS.
- **On-call.** Somebody's phone rings at 3 a.m. when login fails. You see this cost as rota payments, tired people and people leaving.
- **Compliance evidence.** The auditor wants proof of how *your* login server stores passwords, changes keys and logs access.

**Buying costs you:**

- **Licences or usage fees.** Per user, per message, per tenant. They usually rise as you grow, and sometimes because the vendor has power at renewal.
- **Integration.** Connecting the product to your systems, moving data and users, and testing.
- **Customisation.** The flows, templates, extensions and plugins that make it fit, plus the cost of testing them again at every upgrade.
- **Running and admin.** Someone owns the vendor relationship, the configuration, access reviews and raising incidents.
- **Vendor assurance (checking the vendor).** Security questionnaires, reading SOC 2 reports, agreeing the DPA and checking again every year.
- **Exit.** The cost of leaving one day: exporting data, moving users, the notice period and running old and new together.

> **Watch out!** Two figures are left out of TCO models more than any others. One is the **maintenance tail of a build** (the upkeep cost afterwards): year 2 onwards usually costs 40–60% of the year 1 build, every year, for ever. The other is the **exit cost of a purchase**. A model without both is a sales document, not a TCO.

**In plain English:** total cost of ownership is everything a choice will cost over its real life, not just the first bill or the first sprint. Most of it is hidden at the start.

**The everyday analogy:** buying a car. The price in the showroom is the visible part. Insurance, fuel, servicing, tyres, parking and the value you lose when you sell it often cost more over five years than the car did. A home-built login server is a kit car (a car you build yourself): cheap parts, and every weekend for the rest of its life. But a car's running costs are well known and published. A build's running costs are guesses made by the people who want to build it.

#### The worked model: customer identity, five years

The figures below are **illustrative**. They show the method, not real vendor prices. The assumptions are:

- a fully loaded engineer costs **£95K** a year;
- NexaCorp has about 180,000 active customer logins per month today, growing about 20% a year;
- "buy" means extending AuthPilot, which already runs the SMB app's login, to every customer login. Microsoft Entra External ID was modelled in the same way and came out at about £1.3M. That is so close that TCO alone does not separate the two buy options.

**Option A: build NexaAuth (illustrative, £K)**

| Cost line | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 | 5-year total |
|---|---|---|---|---|---|---|
| People: 6 engineers to build, then 3 to maintain | 570 | 285 | 285 | 285 | 285 | 1,710 |
| Security: threat models, pen tests, audits | 60 | 60 | 60 | 60 | 60 | 300 |
| On-call and incident response | 15 | 30 | 30 | 30 | 30 | 135 |
| Run: compute, databases, Key Vault, HSM, logs | 24 | 36 | 36 | 36 | 36 | 168 |
| Compliance evidence: SOC 2 and PCI DSS scope | 20 | 20 | 20 | 20 | 20 | 100 |
| **Total** | **689** | **431** | **431** | **431** | **431** | **2,413** |

**Option B: extend AuthPilot to every customer login (illustrative, £K)**

| Cost line | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 | 5-year total |
|---|---|---|---|---|---|---|
| Licences, growing with users | 95 | 114 | 137 | 164 | 197 | 707 |
| Integration and user migration: broker portal and LedgerOne logins | 90 | 0 | 0 | 0 | 0 | 90 |
| Customisation: branding, custom flows, extensions | 25 | 25 | 25 | 25 | 25 | 125 |
| Run and admin: half an engineer | 48 | 48 | 48 | 48 | 48 | 240 |
| Vendor assurance and security review | 15 | 15 | 15 | 15 | 15 | 75 |
| **Total** | **273** | **202** | **225** | **252** | **285** | **1,237** |
| Exit provision, if ever exercised | | | | | | 120 |

(HSM is a secure box for keys. "Pen tests" are friendly attack tests. The "exit provision" is money kept aside in case you leave.)

Buying costs about **£1.24M** over five years, or **£1.36M** with money set aside for leaving. Building costs about **£2.41M**. That is a **gap of about £1.2M before opportunity cost**.

Then add opportunity cost. Those six engineers would otherwise help ship embedded insurance at checkout. Divya estimates that a one-quarter delay to it costs about **£400K of gross margin** (illustrative). That figure never appears on any bill, but it is real.

"Where are the servers in this bill?" asks Seema.

"In one of the small slices," you say. "The big slice goes on holiday twice a year."


```mermaid
pie
  title Build NexaAuth, 5-year TCO by line, £K, illustrative
  "People" : 1710
  "Security" : 300
  "Run" : 168
  "On-call" : 135
  "Compliance evidence" : 100
```

> **Aha!** 71% of the build cost is people. So what is the real question behind "build or buy?" It is "what should these six engineers do for the next five years?" When you ask it that way, Amit's team see the problem themselves.

#### The worked model: notifications, five years

Notifications have three realistic options:

- **A, build** a full NexaNotify engine, replacing NotifyHub and the in-house senders;
- **B, buy NotifyHub** for every customer message, behind a thin NexaCorp adapter that keeps the main consent records and the delivery proof in NexaCorp's own stores;
- **C, compose on rented channels**: a thin in-house layer (templates, preferences, audit trail) on Azure Communication Services for email and SMS, and Azure Notification Hubs for push.

Channel fees are the costs per email and per SMS. Options A and C pay them at cost price. NotifyHub's enterprise plan includes them in the licence, with an extra margin, which is normal for this kind of platform.

**Five-year notifications TCO (illustrative, £K)**

| Cost line | A: Build | B: NotifyHub plus adapter | C: Compose on Azure channels |
|---|---|---|---|
| People: build and maintain | 952 (4, then 1.5 engineers) | 240 (half an engineer on the adapter and stores) | 570 (2, then 1 engineer) |
| Licence, including channel fees | 0 | 400 | 0 |
| Channel fees: email, SMS, push | 250 at cost | included | 250 at cost |
| Integration and migration | in build | 90 | in build |
| Run: compute, storage, logs | 185 | 25 | 100 |
| Security, compliance and vendor assurance | 75 | 50 | 50 |
| **5-year total** | **1,462** | **805** | **970** |
| Exit provision, if ever exercised | 0 | 60 | 20 |

Option B is the cheapest, mostly because NexaCorp already uses NotifyHub and its enterprise plan includes the channel fees. But cheap is not the whole decision. Commerce's real objections were not about cost.

They were about **control** (who owns consent and preferences) and **evidence** (can NexaCorp prove delivery to a regulator years later?). Divya, however, cares most about time. These trade-offs are exactly what the decision matrix is for.

> **Boundary check:** a TCO model compares *money and effort*. It says nothing about risk, speed or control, which is why the matrix exists. For example, it cannot tell Divya which option helps her customers this year. It is also only as honest as its assumptions. Write them at the top, as the identity model does, and set them again at month 12 using real figures.

**Edge cases and exceptions:**

- **Salaries rise and so do licences.** Keeping £95K the same for five years makes the build look a little too good. A 20% licence growth line may make the purchase look too good or too bad. Put both growth rates in the assumptions, so nobody argues about hidden ones.
- **Discounting.** A pound in year 5 is worth less than a pound today. The simple model ignores this. If Finance asks for NPV (net present value, all future money in today's value), use the same discount rate for every option, or the comparison is unfair.
- **Opportunity cost counted twice.** Show it separately, as Template 3 does. If you add the £400K to the build's cash total and also count the engineers' salaries, you count the same people twice.
- **Shared costs.** Identity's running cost may sit in a shared platform subscription. Split it using tags before you compare, or the build looks cheaper than it is.

> 🔗 **Deep dive:** For how to turn platform choices into honest cost comparisons, see [Services · Ch 8 · Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see) and [Messaging · Ch 7 · The honest cost method](#messaging-choosing/h-the-honest-cost-method). For the engineering inside a notification pipeline (sending to many, retries, quiet hours), see [System Design · Case 3 · The notification pipeline](#sd-case-news-feed/h-deep-dive-8-the-notification-pipeline).

> **Mini-challenge:** Arjun says the build TCO is unfair: "Once it's built, three engineers is too many. One could run it." Run the identity build model again with **one** maintainer from year 2. Does build beat buy?

<details><summary>Answer</summary>

One maintainer costs £95K a year in years 2–5, instead of £285K. That saves £190K × 4 = £760K. So build comes to about **£1.65M**. Buy is still about **£1.24M**, or **£1.36M** with the exit money. Build still loses, and the *risk* rises a lot.

- One person is a single point of failure (if they are away, everything stops) for every login at NexaCorp.
- One person cannot keep up with new attack methods, passkeys, law changes and SOC 2 evidence alone.
- An on-call rota for a one-person service is not a rota.

The useful lesson for Arjun: when an argument needs very hopeful assumptions to win, the assumptions are the risk.

</details>

### Open source: free as in puppy

**In plain English:** open source gives you the code free, but not the care. You still pay to run it, fix it, secure it and understand it. And you depend on a community or company you do not control.

Open source is the third path, and teams often treat it as "buying without the bill". It is not. A common joke says open source is **free as in speech, free as in beer, or free as in puppy**.

A puppy costs nothing to take home. Then it needs food, training and vet bills for fifteen years. But a puppy cannot change its licence.

An open-source project can, and several famous ones have. That is why question 2 below exists.

A team at NexaCorp may want to use an important open-source part. Examples are a self-hosted login server, a notification framework or a workflow engine. Then the team answers four questions.

#### 1. Is the community healthy?

A project with one maintainer (person who looks after it) and an excited README is a risk. Look at:

- **Maintainers and bus factor.** (Bus factor: how many people must leave before the project stops.) How many people can merge and release? Do they work for more than one organisation?
- **How often it releases.** Regular releases, with security fixes also added to older supported versions?
- **How fast issues and PRs get answers.** Do security reports get a reply within days?
- **Governance (who controls it).** Is it a foundation project (Apache, CNCF, Linux Foundation, OpenJS), or controlled by one company?
- **Signals you can check by machine.** The OpenSSF Scorecard checks things like branch protection, signed releases and fixed dependency versions. The CHAOSS project defines measures of community health.

#### 2. What does the licence actually allow?

| Licence family | Examples | What it means for NexaCorp |
|---|---|---|
| **Permissive** | MIT, Apache 2.0, BSD | Use, change and ship freely if you give credit. Apache 2.0 adds a clear patent permission. Usually fine. |
| **Weak copyleft** | LGPL, MPL 2.0 | Changes to the library itself must be shared. Linking to it is usually fine. A lawyer should look. |
| **Strong copyleft** | GPL v2 and v3 | If you give out software that includes it, you may have to release your source code. Fine for internal tools, but needs review for anything you ship. |
| **Network copyleft** | AGPL v3 | Offering it *as a network service* can force you to share the source. Many large companies review this case by case. |
| **Source-available** | BUSL, SSPL, Elastic License, RSAL | **Not open source** by the OSI definition. Limits competing commercial use. Read every clause. |

("Copyleft" means: if you use this code, your changes must be shared under the same rules.)

> **War story:** Licence risk is not just theory. Several widely used projects have changed licence in recent years:
>
> - **Elasticsearch** moved away from Apache 2.0 in 2021, and the community made a copy (a fork) called **OpenSearch**.
> - **Terraform** moved to the Business Source License in 2023, and the community forked it as **OpenTofu**.
> - **Redis** moved to source-available licences in 2024, and the community forked it as **Valkey**.
>
> Some of these projects later added an open-source licence option again. In every case, companies had to decide quickly: stay, pay or follow the fork. Check each project's current licence before you depend on it.

#### 3. Who supports it at 3 a.m.?

"Login is down, and it's 3 a.m.," says Sanjay. "Who do I call?"

"There's a very good forum," says Arjun.

"Does the forum pick up the phone?"

There are four answers to Sanjay. They go from cheapest to most expensive in money, and in the opposite order in risk:

1. **Community only.** GitHub issues and kindness. Acceptable for tools that are not critical.
2. **Your own experts.** You become a maintainer in practice. Budget for it, and send your fixes back to the main project ("upstream"), so you are not running a private copy.
3. **Commercial support** from the project's company or another company, with an SLA.
4. **Managed open source.** A cloud provider runs it for you, such as Azure Database for PostgreSQL, Azure Managed Redis or Azure Kubernetes Service. You get the open standard *and* someone else is on call.

> **Aha!** Managed open source is often the best choice for context capabilities. You keep the **ability to move, because the interface is open** (PostgreSQL wire protocol, Kubernetes APIs, the Redis protocol). You **rent the operations** (the running). Your exit plan is "run the same open software somewhere else", which is one of the cheapest exits there is.

#### 4. Will you fork it?

Forking an open-source project to add "just one feature" is the open-source form of the customisation trap. Every new release from the main project must be merged by hand. Within two years you are looking after your own private version.

The rule at NexaCorp is: **send changes upstream, use extension points (places made for add-ons), or do not use it.** A private fork needs an ADR and a named owner.

Here is the lifecycle NexaCorp now follows for every important open-source dependency:

```mermaid
stateDiagram-v2
  [*] --> Proposed
  Proposed --> Assessed : health, licence and support checked
  Assessed --> Rejected : licence or health fails
  Assessed --> Adopted : ADR accepted and owner named
  Adopted --> Watched : licence change or maintainer loss
  Watched --> Adopted : risk resolved
  Watched --> Exiting : fork or replacement chosen
  Adopted --> Exiting : better option on the radar
  Exiting --> Retired : last usage removed
  Rejected --> [*]
  Retired --> [*]
```

**Worked example: Arjun's fallback plan.** When the matrix went against NexaAuth, Arjun proposed a self-hosted open-source login server instead: "no licence fee, no lock-in". The four questions were answered in one afternoon, with illustrative findings:

| Question | Finding | Verdict |
|---|---|---|
| Community health | Hosted by a foundation, several maintainers from different employers, regular security releases | Pass |
| Licence | Permissive | Pass |
| 3 a.m. support | Nobody at NexaCorp has run it; commercial support is available at a cost | Budget needed |
| Fork risk | Two custom flows would need extensions, not a fork | Pass, if extensions only |

It passed the open-source checks. It still lost to AuthPilot. The TCO now included two engineers to run and secure it, plus support, and it was no faster to get value from. Open source changed *who* NexaCorp would depend on. It did not change *whether* NexaCorp would be building and running a login platform.

> **Boundary check:** the four questions test whether a project is safe to depend on, not whether you should depend on it at all. A healthy, permissive project still brings the full running, fixing and on-call cost of a build, unless someone else runs it.

**Edge cases and exceptions:**

- **Hidden licences further down.** A permissive library can bring in a copyleft dependency. Scan the whole tree of dependencies with a tool that understands SPDX (standard licence codes), not just the top package.
- **The maintainer stops answering.** Move the project to Watched in the lifecycle, and set a date by which you will fork, pay a maintainer or leave.
- **Security fixes only in the paid edition.** Some "open core" projects add old-version fixes only for paying customers. Check before you assume the free version will be fixed.

> 🔗 **Deep dive:** For licence and ownership safety when AI tools write or suggest code, see [Agentic SDLC · Ch 9 · IP and licensing safety](#agentic-enterprise/h-ip-and-licensing-safety).

### Vendor lock-in is a price, not a sin

**In plain English:** whatever you choose, leaving it later will cost something. Do not pretend you can avoid that. Work out the cost of leaving, decide if what you get is worth it, and plan the exit before you sign.

**The everyday analogy:** a mobile phone contract. You sign for 24 months, and leaving early costs a fee. What makes switching bearable is **keeping your number**: a standard lets you take your number with you. OIDC does the same for identity. But a phone company cannot keep your contacts from you, and a SaaS vendor can hold your data in a format nobody else reads. That is why the data row comes first in the table below.

Arjun's strongest argument for NexaAuth is lock-in: "If we buy AuthPilot, they own us. At every renewal they'll raise the price, and we can't leave."

He is right that lock-in is real. He is wrong that building avoids it. **Every choice locks you into something.**

- Building locks you into your own team. You depend on their time, their knowledge and their wish to stay.
- Open source locks you into a community and its licence decisions.
- Buying locks you into a vendor's roadmap, prices and data formats.

The useful question is not "how do we avoid lock-in?" It is: **"What will it cost to leave?"** **And is the value we get while we stay worth that cost?** Lock-in is the price you pay for the vendor's value, so pay it on purpose. For example, if twenty services call a vendor's own API, leaving means changing twenty services.

Lock-in has five parts. Check each one:

| Ingredient | The question | Identity example | Notifications example |
|---|---|---|---|
| **Data** | Can we get all our data out, in a usable format, with no fee or delay? | Can we export user records *and* password hashes (scrambled passwords) made with a known method? | Can we export templates, preferences and the delivery audit log? |
| **Interfaces** | Do our systems call the vendor's own API or an open standard? | OIDC and OAuth 2.0 are standards, so apps can move | A private send API means every caller depends on the vendor |
| **Skills** | Is the knowledge useful elsewhere? | Identity protocols are; one vendor's policy language is not | A template language belongs to one vendor |
| **Contract** | Notice periods, auto-renewal, help at the end, price limits | 12-month auto-renewal with 90 days' notice | Promised volumes with penalties if you send fewer |
| **Process** | How many workflows and people depend on the vendor's screens? | The helpdesk works in the vendor's admin screen | Marketing builds campaigns in the vendor's editor |

> **Aha!** The cheapest protection against identity lock-in costs nothing extra. **Insist that every application uses OIDC and OAuth 2.0**, never the special features of the vendor's own SDK. The standard *is* the protective layer. Suppose you must change identity providers. Then apps change a metadata URL (the address of the settings) and a client registration, not their code.

> 🔗 **Deep dive:** For how to talk about a cloud provider's managed services without sounding locked in, see [System Design · Talking about Azure without sounding vendor-locked](#sd-interview-framework/h-talking-about-azure-without-sounding-vendor-locked).

**Worked example: pricing the AuthPilot lock-in.** The exit plan (Template 5) puts the cost of leaving AuthPilot at about £120K and six to nine months, illustratively. Compare that with what staying gives: about £1.2M less than building over five years, and no login platform for NexaCorp to run.

Paying a known £120K price to be free to leave, for £1.2M of value, is a good deal. Lock-in is a problem only when the exit cost is unknown, or close to the value of staying.

> **Boundary check:** an exit plan lowers the *cost* of leaving. It does not make leaving free or fast. Some things cannot move at all. Customer password hashes often cannot be exported, so the plan assumes customers sign up again. And an exit plan that has not been tested is a guess.

**Edge cases and exceptions:**

- **The vendor is bought by another company.** New owners may change prices, roadmap or where data is kept. That is why "change of ownership" is an exit trigger in Template 5.
- **A standard with private additions.** Vendors add claims (facts about the user) and flows on top of OIDC. Each one you use is a small lock-in. The condition "no SDK features outside the standards without an ADR" keeps the list short.
- **Lock-in through people, not technology.** If the helpdesk only knows the vendor's screens, switching means training them again. Count that in the exit estimate.

#### Exit strategies, from cheapest to most expensive

1. **Data export clauses and regular exports.** Export the data every month in a documented format, and *test the import somewhere else* once a year. An export you have never restored is a hope, not a plan.
2. **Standards at the joins.** Use OIDC for identity, SMTP or standard webhooks where possible, OpenTelemetry for monitoring data and SQL for data.
3. **Contract clauses.** Ask for help at the end of the contract, and a limit on price rises at renewal. Ask for return of data and proof that it was deleted. Ask for notice periods you can accept and no penalties for low volume in year 1. Also ask for the right to audit or to receive a yearly SOC 2 Type II report.
4. **A thin protective layer, only where it pays.** Use a port-and-adapter layer when the vendor API is private, used by many callers, and likely to change. Do not wrap a standard. That adds code without making leaving easier.
5. **Escrow.** A third party holds the source code and releases it if the vendor fails. It is useful for smaller vendors of critical software that you host yourself. It is almost useless for multi-tenant SaaS (one system shared by many customers), because you would get code but not the ability to run it.
6. **Ability to run two systems at once.** For the most critical systems, keep the ability to run old and new side by side during an exit. It is expensive, so keep it for systems where failure would be a disaster.

Here is the protective layer NexaCorp chose for notifications:

- Callers depend on NexaCorp's **own** notification contract, provided by a small `notify-adapter` service. No team calls NotifyHub directly.
- NexaCorp's database holds the main consent records.
- Every delivery event that NotifyHub reports is copied into NexaCorp's own evidence store.
- A second adapter, small on purpose, for Azure Communication Services is the tested exit path. It is practised in a yearly drill.

So leaving NotifyHub is a configuration change plus moving the templates, not rewriting twenty services.

```mermaid
flowchart LR
  subgraph callers["Callers across NexaCorp"]
    P["Payments service"]
    L["LedgerOne renewals"]
    C["Claims service"]
  end
  subgraph core["Thin layer NexaCorp owns"]
    API["Notification API<br/>notify-adapter"]
    PREF["Consent and<br/>preferences master"]
    AUD["Delivery evidence<br/>store"]
  end
  P --> API
  L --> API
  C --> API
  API --> PREF
  API --> VA["NotifyHub adapter<br/>primary"]
  API -.->|"exit path, drilled yearly"| XA["Azure adapter"]
  VA --> NHUB["NotifyHub SaaS"]
  XA --> ACS["Azure Communication Services"]
  NHUB -->|"delivery events"| AUD
```

> 🔗 **Deep dive:** The port-and-adapter shape behind this design is covered in [Design Patterns · Ch 1 · Hexagonal architecture (ports and adapters)](#dp-layered-hexagonal-clean/h-pattern-hexagonal-architecture-ports-and-adapters). Translating a vendor's model at the border is covered in [Design Patterns · Ch 6 · Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer). For shared login through open identity standards, see [Design Patterns · Ch 12 · Federated Identity](#dp-ops-security/h-pattern-federated-identity).

> **Ivory tower alert:** "Hide every vendor behind our own interface" sounds careful. In practice it doubles your integration work. It hides the vendor's best features behind an API that only offers what every vendor has. And that layer becomes a home-made product you must maintain.
>
> NexaCorp's rule is to add the layer only when **all three** are true. The vendor interface is private, many callers use it, and you can name a realistic reason to switch within five years.

#### Vendor due diligence, as a conversation rather than a questionnaire

Sanjay's corridor questions became a proper due-diligence (careful checking) process. The trick is to *start* it at the same time as the price talks, not after Divya has fallen in love with the demo.

```mermaid
sequenceDiagram
  participant G as Divya, VP Product
  participant Y as You, architect
  participant J as Sanjay, CISO
  participant K as Seema, CFO
  participant V as NotifyHub sales
  G->>Y: We want NotifyHub for everything, live in two weeks
  Y->>G: Agree the decision weights with Sanjay first
  Y->>V: Send due-diligence pack and exit questions
  V-->>J: SOC 2 Type II report, sub-processors, DPA
  J->>Y: Data residency OK in EU, health data needs a clause
  V-->>K: Pricing, volume tiers, renewal terms
  K->>Y: Year 3 price uplift is uncapped
  Y->>V: Ask for a cap, export rights and termination help
  V-->>Y: Cap agreed, nightly export, delivery events by webhook
  Y->>G: Scorecard and TCO ready for the decision meeting
```

> **Mini-challenge:** a team wants to wrap Azure Service Bus behind a home-made "NexaQueue" interface "in case we ever switch". Use the three-part rule from the alert above. Should they?

<details><summary>Answer</summary>

Probably not. Service Bus is widely used at NexaCorp, so that part is true. The other two are not.

- The team cannot name a realistic reason to switch within five years.
- If NexaCorp ever did change message brokers, the real cost would be in behaviour (sessions, ordering, dead-lettering of failed messages). A thin wrapper cannot hide that anyway.

Wrapping it would hide useful features such as sessions and dead-lettering behind an API with only the basics, and add a home-made product to maintain.

</details>

> **Boundary check:** a SOC 2 Type II report covers the controls the vendor chose to include, over a period that has already ended. Read the scope, the exceptions and the "complementary user-entity controls": the things the report says *NexaCorp* must do for the vendor's controls to work. A clean report with a narrow scope proves less than it seems. For example, it may leave out the one service that you want to buy.

**Edge cases and exceptions:**

- **The contract already exists.** A team signed with NotifyHub with no review, so this checking happened afterwards. Treat each gap it finds as an exception with an owner and an end date ([Chapter 7 · Exceptions with an expiry date](#ea-governance/h-exceptions-with-an-expiry-date)). It is not a reason to remove a working service overnight.
- **A sub-processor changes during the contract.** The 30-day notice in Template 4 only helps if someone reads it. Send the vendor's notices to a shared mailbox that Sanjay's team checks, not to the person who signed.
- **The vendor adds AI features that touch your data.** Ask in writing whether customer content is used to train or improve models. Put the answer into the DPA. A feature that is on by default can change what you agreed to.

### The weighted decision matrix, and why weights come first

**In plain English:** list the options. Agree what matters, and how much, *before* you score anything. Score each option and add up. Then check how much the answer depends on the weights you chose.

**The everyday analogy:** looking for a house with a partner. You agree on Saturday morning that the journey to work counts for 30% and the garden for 10%. Then the house with the beautiful garden and the two-hour journey does not win just because you loved it when you visited. If you agree weights after the visit, they quietly move to suit the house you love. But house hunters score houses they have seen. Architects often score options that do not exist yet, so the scores are less certain than the weights.

Now you have all the parts: core vs context, evolution, TCO, open-source health and lock-in. A **weighted decision matrix** brings them together into one open comparison. It works in five steps.

1. **List the options.** Always include at least three. A matrix with two options is usually a yes-or-no vote in disguise.
2. **Agree the criteria and their weights *before* anyone scores the options.** This step keeps the matrix honest. Once people have seen scores, they will choose weights that make their favourite win, without noticing.
3. **Score each option on each criterion** from 1 to 5. Write down what the numbers mean: "5 means live in under a month, 1 means more than two quarters". Several people score alone, then compare notes.
4. **Multiply and add.** Weighted score = sum of score × weight.
5. **Run a sensitivity analysis.** Ask which weights or scores would have to change to change the winner. If a small, believable change does it, the decision is close: say so and decide on other grounds. If no believable change does it, decide and move on.

Here is the decision tree NexaCorp now runs *before* building a matrix. Most requests never need the full matrix.

```mermaid
flowchart TD
  A["New capability needed"] --> B{"Is it core,<br/>a reason customers choose us?"}
  B -->|"Yes"| C{"Does a product<br/>already do it well?"}
  B -->|"No, context"| D{"Is it a commodity<br/>sold by the unit?"}
  C -->|"No"| E["Build and own<br/>ADR plus product owner"]
  C -->|"Yes"| F["Buy and differentiate on top<br/>weighted matrix"]
  D -->|"Yes"| G["Rent the utility<br/>no matrix needed"]
  D -->|"No"| H{"Do we own rules<br/>no product captures?"}
  H -->|"Yes"| I["Compose a thin core<br/>on bought or rented parts"]
  H -->|"No"| J["Buy a product<br/>weighted matrix and exit plan"]
```

#### The identity matrix

Sanjay, Divya, Amit, Arjun and you agreed these weights on a Tuesday, before anyone had scored anything. Scores go from 1 to 5. The highest possible weighted score is 500.

| Criterion | Weight | Build NexaAuth | Extend AuthPilot | Entra External ID |
|---|---|---|---|---|
| Security and compliance posture | 25 | 2 | 4 | 4 |
| Time to value | 15 | 1 | 5 | 3 |
| 5-year TCO | 20 | 2 | 4 | 4 |
| Fit with the existing estate and skills | 10 | 2 | 4 | 4 |
| Flexibility and control of the customer experience | 10 | 5 | 4 | 3 |
| Exit cost and lock-in | 10 | 5 | 3 | 3 |
| Operational load on NexaCorp | 10 | 1 | 4 | 4 |
| **Weighted total** | **100** | **235** | **405** | **365** |

("Posture" means how strong it is. "Estate" means the systems you already have.) AuthPilot scores 5 on time to value because it already runs the SMB app's login. Entra External ID would need a new integration and moving the SMB app's users too.

**Sensitivity analysis.** Amit argued that flexibility of the customer experience matters more than TCO. Ritu asked what happens if NexaCorp decides it wants one identity platform for staff and customers. The group tested both.

| Scenario | Build | AuthPilot | Entra External ID | Winner |
|---|---|---|---|---|
| Agreed weights | 235 | 405 | 365 | AuthPilot |
| Flexibility 20, TCO 10 | 265 | 405 | 355 | AuthPilot |
| One identity platform for staff and customers: fit 20, time 5, AuthPilot's fit re-scored 3, Entra's 5 | 245 | 375 | 395 | Entra External ID |
| AuthPilot renewal price rise with no limit: its TCO score drops to 3 | 235 | 385 | 365 | AuthPilot |

The sensitivity table told the room two things:

- **Build never wins under any believable weighting.** That ended the NexaAuth argument respectfully, using Amit's own weights.
- **The choice between the two purchase options depends on one strategic assumption:** whether NexaCorp wants one identity platform for staff (already on Microsoft Entra ID) and customers. Today it does not need one, and AuthPilot is in place. That assumption goes into the context section of the ADR. The AuthPilot renewal becomes the time to check again, and Entra External ID is named as the fallback in the exit plan.

#### The notifications matrix, and the weights argument

The notifications matrix was harder, and taught more. Sandeep, Divya, Sanjay, the head of compliance and you agreed the weights first. Compliance insisted on the top line. Proof that a customer received their policy documents and renewal notices is a **legal duty**, and a regulator can ask for it years later.

| Criterion | Weight | A: Build | B: NotifyHub plus adapter | C: Compose on Azure channels |
|---|---|---|---|---|
| Proof of delivery and audit evidence NexaCorp controls | 20 | 4 | 4 | 5 |
| Time to value | 15 | 1 | 5 | 3 |
| 5-year TCO | 20 | 2 | 5 | 4 |
| Channel breadth and deliverability | 15 | 2 | 5 | 3 |
| Control of consent, preferences and templates | 10 | 5 | 4 | 5 |
| Exit cost and lock-in | 10 | 5 | 3 | 4 |
| Operational load | 10 | 1 | 5 | 3 |
| **Weighted total** | **100** | **275** | **450** | **390** |

Option B scores 4 on evidence, not 3, only because of two conditions in its design. NotifyHub must send a delivery event for each message by webhook. NexaCorp stores those events in its own evidence store.

Then the argument started. After seeing the scores, Arjun and Commerce's tech lead proposed "control-first" weights: "Control and exit matter more than speed. We're an insurer, not a start-up."

You did not argue. You ran their weights in front of them:

| Scenario | Build | NotifyHub plus adapter | Compose | Winner |
|---|---|---|---|---|
| Agreed weights | 275 | 450 | 390 | NotifyHub |
| Commerce's weights: control 25, exit 20, time 5, TCO 10, channels 10 | 360 | 415 | 420 | Compose, narrowly |
| No delivery-event webhooks, no adapter: B's evidence and exit scores drop to 2 | 275 | 400 | 390 | NotifyHub, barely |
| That, plus 10× message volume makes NotifyHub's tier pricing worse: TCO score 3 | 275 | 360 | 390 | Compose |

This table taught two lessons.

1. **Even with Commerce's own weights, building came last.** The argument was never really "build vs buy". It was "how much control do we need over a bought service?"
2. **Option B is only strong with its conditions.** Without delivery events and the adapter, its lead almost disappears. So the delivery-event webhook and the export rights went into the contract as must-haves, and the adapter became a condition of the decision.

Then you asked Commerce the question that settled it: "What does *control* actually mean to you?" Their answer was clear. They wanted to own the consent model, the preference data and the event design, and they never wanted to be trapped again.

Option B's design gives them all three. So Commerce's engineers now **own the `notify-adapter`, the consent store and the event design**. That is the part that really is special to NexaCorp. NotifyHub does the ordinary delivery.

> **Aha!** Sensitivity analysis turns a fight about *answers* into a talk about *values*. "Build vs buy" arguments are almost never really about technology. They are about how much each person cares about speed, control, cost and risk. Show those weights openly, and the argument becomes shorter and kinder.

> **Aha!** A sensitivity table also tells you **which contract clauses matter**. The case where NotifyHub's lead disappears is your list of things to agree before you sign.

Divya got her speed: the in-house senders are being moved onto NotifyHub within a quarter, not a year.

> 🔗 **Deep dive:** For another full worked scorecard, with candidates, weights and a recommendation, see [Messaging · Ch 7 · The scorecard](#messaging-choosing/h-the-scorecard). For a scorecard plus a time-limited bake-off (a side-by-side test) for tool decisions, see [Agentic SDLC · Ch 2 · The evaluation scorecard](#agentic-stack/h-the-evaluation-scorecard).

> **Mini-challenge:** Seema asks, "Why not just pick the option with the lowest TCO and skip the matrix?" Give her a one-sentence answer and one NexaCorp example.

<details><summary>Answer</summary>

**One sentence:** TCO measures cost, but the decision must also weigh risk, speed and control. The matrix lets you compare those with cost openly, not only in someone's head.

**Example:** On TCO alone, NotifyHub beats composing on Azure channels for notifications by about £165K. But TCO says nothing about whether NexaCorp can prove delivery to a regulator. The matrix showed that without the delivery-event clause and the adapter, NotifyHub's lead shrinks to 10 points.

With 10× more messages, it loses. So the matrix told Seema which conditions make the cheap option safe, and those went into the contract.

</details>

> **Boundary check:** a matrix can only rank the options you put into it, and it hides hard limits inside averages. For example, a vendor that cannot keep data in the EU should not just score 1 on one line. Remove it before scoring. Use **must-have gates** (pass or fail rules) first, then weights for everything that is a real trade-off.

**Edge cases and exceptions:**

- **Counting twice.** "5-year TCO" and "operational load" can both count the same engineers. Write down what each criterion covers, so a cost appears on one line only.
- **Almost a tie.** If two options are within about 5% of the highest possible score, the matrix has done its job by showing that it is close. Decide on strategy or risk, and record why.
- **Scores from one fan.** Several people score alone and then agree. This catches the person who gave their favourite 5 on everything.

### Trap 1: "we'll just build a small one"

**In plain English:** the first version of almost anything is quick and impressive. The expensive part is all the work needed to keep it safe, complete and maintained for years. That part never appears in the first estimate.

**The everyday analogy:** the "small kitchen update". New cupboard doors, a weekend's work. Then the doors do not fit the old cupboards, and the work surface must go. The water pipes are behind it. In month three you are doing the electric wiring.

But in the end you finish a kitchen. A home-made platform is never finished. Its upkeep goes on as long as the system lives.

Every home-made platform at NexaCorp started as "a small one".

- LedgerOne, the old core system, began twelve years ago as "a small policy admin tool".
- Each of the two duplicate payment services from Chapter 2 began as "a small wrapper".

The pattern is so easy to predict that you can draw it as a team's feelings over time:

```mermaid
journey
  title The small one, as Amit's team would have lived it
  section Quarter 1
    Core login works in two weeks: 5: Team
    Demo to leadership: 5: Team, Leadership
  section Quarter 2
    Password reset and email verification: 4: Team
    MFA, lockout and bot attacks: 2: Team
    Pen test finds token replay: 1: Team, CISO
  section Year 2
    Passkeys requested by customers: 2: Team
    SOC 2 evidence for key rotation: 2: Team, Auditor
    Two engineers leave, one remains: 1: Team
  section Year 3
    Nobody dares touch the token code: 1: Team
    Proposal to replace it with a product: 3: Leadership
```

The trap works because **the first 20% of the capability takes 20% of the effort and gives 80% of the demo**. The other 80% of the effort goes on the edge cases (unusual situations) that make it safe and complete:

- account recovery;
- abuse and fraud;
- following standards;
- accessibility (usable by people with disabilities);
- localisation (other languages and countries);
- audit evidence;
- upgrades.

None of that shows in the demo.

How to spot it in an RFC:

- The estimate covers building, not running. There is no year 2 line.
- The scope lists features, not the non-functional requirements (qualities): security, availability, audit and accessibility.
- The word "just" appears: "just JWTs", "just a queue", "just a template".
- Nobody has named the owner in year 3.
- The comparison is with the vendor's *price*, not the vendor's *capability*.

> **Try this Monday:** Take any open "let's build it" RFC and add three rows to it. Add **"Year 2 maintenance cost"** and **"Who is on call for this in year 3?"**. Also add **"Ten things a mature product in this area does that we have not listed."** If the authors can fill them in well, the case for building may be real.

**Worked example: rerunning RFC-014 through the checklist.** You took the NexaNotify RFC and ticked the warning signs:

| Sign | RFC-014 |
|---|---|
| No year 2 line | Yes: "two quarters, four engineers", nothing after |
| Features, no non-functional requirements | Yes: template language and admin screen listed; deliverability, bounce handling (failed messages) and audit retention missing |
| The word "just" | Twice: "just a template renderer", "just retries" |
| No year-3 owner | Yes |
| Compared with price, not capability | Yes: NotifyHub's licence against four salaries |

Five out of five. The Commerce team did not argue with the table. They asked to add the missing rows. The honest version became option A in the TCO above, at about £1.46M. The first draft suggested roughly £190K (four engineers for two quarters at £95K a year).

> **Boundary check:** sometimes a small build *is* right: genesis work, a capability that no product covers, or an internal tool whose failure hurts nobody much. The trap is building small *context* that will grow, not building small things at all.

**Edge cases and exceptions:**

- **The vendor really cannot do it.** Check whether "cannot" means "not in the demo" or "not on the roadmap". Ask the vendor in writing, and limit the time of any build to the missing part only.
- **A team needs a success.** Amit's team wanted to own something after Chapter 2. That is a real need. Meet it with real core work (they moved to embedded-insurance checkout), not with a home-made login server.

### Trap 2: "buy, then customise to death"

**In plain English:** you buy a product and then change it until nobody can recognise it. Now you have the costs of building *and* buying. You lose the vendor's upgrades and still pay their licence.

**The everyday analogy:** a leased (rented long-term) car that you have lowered, repainted and given a new engine. It is lovely until the lease ends. The dealer will not take it back, and no garage will service it. But you can see the changes to a car. A product's changes hide in scripts and plug-ins until an upgrade fails.

This opposite trap is quieter, so it is more dangerous. You buy a product so you do not have to build, and then you **build anyway**, inside the product. The changes pile up until the product cannot be upgraded. Then you pay a licence *and* look after your own version.

Here is how it happened at another insurer that a NexaCorp board member once advised. They bought a claims platform so they would not have to build one:

```mermaid
timeline
  title A peer insurer's claims platform, bought to avoid building claims
  Year 1 : Bought to go live in one quarter
         : Twelve custom fields and two scripts
  Year 2 : Custom workflow engine plug-in for SMB claims
         : Direct database writes from LedgerOne
  Year 3 : Version 8 upgrade skipped, too many breakages
         : Vendor support limited on the custom code
  Year 4 : Two versions behind, security patch backported by hand
         : Licence plus a team of four maintaining custom code
  Year 5 : Upgrade estimated at nine months
         : Board asks why claims is slower than competitors
```

NexaCorp's own ClaimFlow is in **year 2 of the same timeline**. It has a dozen custom fields, a custom intake form that Chapter 2's heatmap marked "Simplify", and 14 open requests for changes. Two of them ask LedgerOne to write straight into the database.

You can stop this now, which is far cheaper than stopping it in year 5.

How to avoid it:

- **Use the product's way of working before you change it.** Start with configuration (settings). Then use extension points (APIs, webhooks, the vendor's supported plug-in model). Only then think about customisation. Every customisation needs an ADR and someone who tests it at upgrades.
- **Keep the logic that makes you different outside the product.** NexaCorp's claims triage rules should live in NexaCorp's own service and call ClaimFlow through its API. They should not live inside ClaimFlow's scripting engine.
- **Never write straight into a vendor's database.** It is the fastest way to make upgrades impossible and to cancel your support contract.
- **Budget for the upgrade every year.** If you cannot upgrade within a quarter of a major release, treat it as a slow incident.
- **Track a customisation index:** the number of customisations multiplied by the effort to test each one again at every upgrade. Report it every quarter.

> **Watch out!** The two traps feed each other. A team hurt by "customise to death" promises to build next time. A team hurt by "the small one" promises to buy. The method in this chapter stops the swinging back and forth, because it asks the same questions every time.

**Worked example: ClaimFlow's customisation index.** With illustrative retest efforts:

| Customisation group | Count | Retest effort per upgrade | Index |
|---|---|---|---|
| Custom fields | 12 | 1 hour each | 12 |
| Custom intake form | 1 | 40 hours | 40 |
| Open requests, if all accepted | 14 | 8 hours each on average | 112 |
| **Total if every request is done** | | | **164 hours** |

Today the index is 52 hours per upgrade, more than a week of one engineer's time. If you accept every open request, it becomes three times bigger. That is before counting the two direct database writes.

They cannot be "retested" at all, because any database change from the vendor can silently break them. The index made the decision easy to explain to Sandeep:

- reject the two database-write requests;
- move the triage logic out to a NexaCorp service;
- the remaining requests become configuration.

> **Boundary check:** some customisation is the whole point of buying a product you can configure. The line is between using supported extension points (APIs, webhooks, configuration) and changing the product's insides. The first survives upgrades. The second does not.

**Edge cases and exceptions:**

- **The vendor offers to build your customisation into the product.** Good, if it goes into the main product for every customer. A one-off "professional services" extension (paid custom work) is still your customisation, maintained at their prices.
- **A law forces a change the product cannot make.** Build it outside the product, behind its API, and send a feature request. Do not change the product's insides to meet a deadline.

> 🔗 **Deep dive:** Getting *out* of a heavily customised old product without rewriting everything at once needs the strangler fig and an anti-corruption layer. See [Design Patterns · Ch 6 · Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig). [Chapter 5](#ea-tech-strategy) puts ClaimFlow's simplification into the modernisation waves (stages of updating old systems).

## Boundaries, trade-offs and anti-patterns

A formal process costs time, so save it for the big choices.

**Think of it like this:** you may bake your own special cake, but you don't build your own oven.

> [!IMPORTANT]
> Agree the weights before you score the options. Otherwise people can bend the result towards a favourite.

### When to use a formal build-vs-buy process

"Does every purchase need a matrix now?" asks Divya. "Even a small tool for one team?"

"No. There are five triggers," you say. "If none of them fits, the team decides alone."

She reads the table, and looks for the row that would slow her down. It's the third one:

| Trigger | Threshold | Why |
|---|---|---|
| Engineering effort | More than 2 engineers for more than one quarter | Below that, a team can decide in an ADR without a matrix |
| Contract value | More than £100K over the life of the contract, or a promise of more than 12 months | Procurement (purchasing) and finance need the TCO anyway |
| Data sensitivity | Any customer personal data, payment data or health data leaving NexaCorp's boundary | GDPR, PCI DSS and the CISO need due diligence |
| Blast radius | More than three teams use the capability, or it is on the login or payment path | A wrong choice is expensive to undo |
| Organisation stage | About 100+ engineers, or several teams solving the same problem | Duplication becomes likely, as the two payment services proved |

At NexaCorp's size (about 260 engineers in 22 teams), notifications and identity both hit every trigger.

### When NOT to use it

"So for a date library, I just decide?" asks Amit.

"Please do," you say. "I don't want to know its name."

- **Small choices you can undo.** Examples are a date library, a test tool for one team, or a monthly SaaS tool for five people. These do not need a matrix. Use the team's own ADR, or just decide.
- **Standard items with an obvious default.** The [tech radar](#ea-tech-strategy) may already name a default for the job, such as Azure Service Bus for queues. Then nobody needs to study it again.
- **Real genesis work.** Trying an AI claims-triage idea in a two-week spike is learning, not buying. A matrix needs options, and genesis has none yet.
- **Start-ups and small companies.** Below about 30 engineers, the judgement of the founder or CTO plus a one-page note is faster and good enough. The heavy process belongs at large size.

> **Ivory tower alert:** Suppose every SaaS purchase over £500 needs an architecture-board matrix. Then teams will go around you, just as they did with the old 9-week review queue in [Chapter 1](#ea-what-is). The build-vs-buy method must be **self-service**: teams run it themselves with the template. The architecture function only reviews decisions above the limits.

### Hard boundaries and failure modes

Most of these look like good, careful work at first. For example, 25 criteria feel more serious than seven, until nobody trusts the result.

| Failure mode | What it looks like | The fix |
|---|---|---|
| **Weights after scores** | The favourite option always wins; weights change after the first draft | Fix weights in writing before scoring; record who agreed them |
| **Spreadsheet theatre** | Scores to one decimal place, 25 criteria, nobody trusts it | Use at most 7–8 criteria, whole-number scores and a written meaning for each score |
| **TCO without people** | The "build" option shows only cloud costs | Fully loaded people cost is required, and so is maintenance from year 2 |
| **TCO without exit** | Buying looks cheap because leaving is free on paper | Every buy option includes exit money |
| **Vendor capture** | The criteria are copied from one vendor's feature list | Write criteria from NexaCorp's needs *before* any demo |
| **Analysis paralysis** | A third bake-off, a fourth vendor and six months with no decision | Set a time limit: two to six weeks depending on size, then decide with what you know |
| **Abstraction mania** | Every vendor wrapped in a home-made interface | Add a layer only for private, widely used interfaces that are likely to change |
| **Core inflation** | Every team insists its area is core | The test is a customer's reason to choose NexaCorp, checked with Product and Sales |
| **Sunk-cost loyalty** | "We've already spent £300K building it" | Decide on future costs and benefits only; money already spent is gone either way |

### How to choose: the rule

"Not another 40-page document," Vikram had said. So here is the whole method in one paragraph. He could read it in the lift.

> **Build what makes customers choose you. Buy what is a product. Rent what is a utility. Compose when you have rules of your own that no product covers. Agree the weights before the scores, count five years including people and exit, and write the exit plan before you sign.**

> **Mini-challenge:** a squad (small team) of five wants an analytics SaaS on a 12-month contract, well under the £100K limit. It holds only anonymised (no names) usage data and only their team uses it. Which of NexaCorp's triggers apply, and what process do they need?

<details><summary>Answer</summary>

None of them.

- No engineering build is needed.
- The contract is under both limits.
- No personal data leaves NexaCorp.
- One team uses it.
- It is not on the login or payment path.

They need a short ADR in their own repo and Sanjay's standard SaaS security questionnaire, not a matrix or an architecture review. If the data later stops being anonymised, the data trigger applies and the decision is made again.

</details>

## Templates and artefacts

Copy these into your own repository. Each one is filled in with NexaCorp's month-3 decisions, so you can see how much detail makes a template useful. The blank versions are in [the template library](#ea-templates).

### Template 1: weighted build-vs-buy scorecard, notifications

```markdown
# Sourcing scorecard: customer notifications

- Decision ID: SRC-003   (recorded as ADR-0032)
- Owner: Commerce (Sandeep); notify-adapter owned by Commerce engineers
- Facilitator: Principal architect
- Weights agreed: month 3, week 2, BEFORE scoring, by Sandeep,
  Divya, Sanjay, head of compliance, principal architect
- Scored independently by: 5 people, then reconciled in one session

## Options
A. Build NexaNotify, a full in-house engine (RFC-014)
B. Buy: NotifyHub enterprise tier for all customer messages, behind a thin
   NexaCorp notify-adapter; consent master and delivery evidence in NexaCorp
C. Compose on rented channels: thin in-house layer on Azure Communication
   Services (email, SMS) and Notification Hubs (push)

## Scoring anchors (1-5)
- Time to value: 5 = live in under 1 month, 3 = one quarter, 1 = over 2 quarters
- Evidence: 5 = per-message delivery evidence in NexaCorp's store for 7+ years,
  1 = vendor logs only, 90-day retention
- Exit: 5 = no proprietary interface for callers, 1 = callers coupled to vendor API

| Criterion                                    | Weight | A  | B  | C  |
|----------------------------------------------|-------:|---:|---:|---:|
| Proof of delivery, evidence NexaCorp controls |    20 |  4 |  4 |  5 |
| Time to value                                |     15 |  1 |  5 |  3 |
| 5-year TCO (see TCO sheet)                   |     20 |  2 |  5 |  4 |
| Channel breadth and deliverability           |     15 |  2 |  5 |  3 |
| Control of consent, preferences, templates   |     10 |  5 |  4 |  5 |
| Exit cost and lock-in                        |     10 |  5 |  3 |  4 |
| Operational load                             |     10 |  1 |  5 |  3 |
| **Weighted total (max 500)**                 |  **100** | **275** | **450** | **390** |

## Sensitivity
| Scenario                                              | A   | B   | C   | Winner |
|-------------------------------------------------------|----:|----:|----:|--------|
| Agreed weights                                        | 275 | 450 | 390 | B      |
| Control-first: control 25, exit 20, time 5, TCO 10, channels 10 | 360 | 415 | 420 | C, narrow |
| No delivery webhooks, no adapter (B evidence 2, exit 2) | 275 | 400 | 390 | B, barely |
| ...and 10x volume (B TCO 3)                           | 275 | 360 | 390 | C      |

## Decision
B, with conditions:
1. Contract: per-message delivery events by webhook; nightly export of
   templates and opt-outs; renewal uplift cap; termination assistance.
2. Consent and preferences mastered in NexaCorp, synced to NotifyHub.
3. No team calls NotifyHub directly; all traffic via notify-adapter.
4. Azure Communication Services adapter kept as the tested exit path
   (drill yearly).
Review: at NotifyHub renewal, or if message volume grows more than 5x.
```

### Template 2: weighted build-vs-buy scorecard, customer identity

```markdown
# Sourcing scorecard: customer identity (CIAM)

- Decision ID: SRC-004   (recorded as ADR-0031)
- Owner: Amit's team (integration, migration, identity runbook)
- Security sign-off: Sanjay, CISO

## Options
A. Build NexaAuth, a custom OAuth 2.0 / OIDC server (RFC-015)
B. Extend AuthPilot (already licensed for the SMB app) to every customer login
C. Microsoft Entra External ID for customer identity

| Criterion                                   | Weight | A  | B  | C  |
|---------------------------------------------|-------:|---:|---:|---:|
| Security and compliance posture             |     25 |  2 |  4 |  4 |
| Time to value                               |     15 |  1 |  5 |  3 |
| 5-year TCO                                  |     20 |  2 |  4 |  4 |
| Fit with existing estate and skills         |     10 |  2 |  4 |  4 |
| Flexibility, control of customer experience |     10 |  5 |  4 |  3 |
| Exit cost and lock-in                       |     10 |  5 |  3 |  3 |
| Operational load                            |     10 |  1 |  4 |  4 |
| **Weighted total (max 500)**                |  **100** | **235** | **405** | **365** |

## Sensitivity
| Scenario                                          | A   | B   | C   | Winner |
|---------------------------------------------------|----:|----:|----:|--------|
| Agreed weights                                    | 235 | 405 | 365 | B      |
| Flexibility 20, TCO 10                            | 265 | 405 | 355 | B      |
| One identity platform for staff and customers     | 245 | 375 | 395 | C      |
| (fit 20, time 5; B fit 3, C fit 5)                |     |     |     |        |
| AuthPilot renewal uplift uncapped (B TCO 3)       | 235 | 385 | 365 | B      |

Build does not win under any weighting the group considered plausible.
Assumption to monitor: NexaCorp does not need one identity platform for
staff and customers. Revisit at AuthPilot renewal.

## Conditions of the decision
1. Every application integrates through OIDC / OAuth 2.0 only; no AuthPilot
   SDK features outside the standards without an ADR.
2. Broker portal and LedgerOne logins migrate to AuthPilot within 2 quarters;
   Amit's freed engineers move to embedded-insurance checkout.
3. Step-up authentication for card payments reviewed against PCI DSS v4.0.1
   scope before go-live.
4. Entra External ID named as the fallback in the exit plan.
```

### Template 3: five-year TCO sheet

```markdown
# TCO sheet: customer identity, 5 years (ILLUSTRATIVE figures, £K)

Assumptions
- Fully loaded engineer: £95K/year (salary, employer costs, pension,
  equipment, management overhead) - agreed with Finance
- Monthly active identities: 180K today, +20%/year
- Discount rate: none (simple model; add NPV if Finance asks)
- Opportunity cost shown separately, not added to cash totals

## Option A: Build NexaAuth
| Line                                   | Y1  | Y2  | Y3  | Y4  | Y5  | Total |
|----------------------------------------|----:|----:|----:|----:|----:|------:|
| People (6 build, then 3 maintain)      | 570 | 285 | 285 | 285 | 285 | 1,710 |
| Security (threat model, pen tests)     |  60 |  60 |  60 |  60 |  60 |   300 |
| On-call and incident response          |  15 |  30 |  30 |  30 |  30 |   135 |
| Run (compute, DB, Key Vault, logs)     |  24 |  36 |  36 |  36 |  36 |   168 |
| Compliance evidence (SOC 2, PCI scope) |  20 |  20 |  20 |  20 |  20 |   100 |
| **Total**                              | 689 | 431 | 431 | 431 | 431 | 2,413 |

## Option B: Extend AuthPilot
| Line                                   | Y1  | Y2  | Y3  | Y4  | Y5  | Total |
|----------------------------------------|----:|----:|----:|----:|----:|------:|
| Licences, growing with users           |  95 | 114 | 137 | 164 | 197 |   707 |
| Integration and user migration         |  90 |   0 |   0 |   0 |   0 |    90 |
| Customisation (branding, flows)        |  25 |  25 |  25 |  25 |  25 |   125 |
| Run and admin (0.5 engineer)           |  48 |  48 |  48 |  48 |  48 |   240 |
| Vendor assurance                       |  15 |  15 |  15 |  15 |  15 |    75 |
| **Total**                              | 273 | 202 | 225 | 252 | 285 | 1,237 |
| Exit provision (if exercised)          |     |     |     |     |     |   120 |

## Option C: Entra External ID (summary)
- Modelled the same way: ~£1.3M over 5 years, plus a similar exit provision

## Opportunity cost (not in totals)
- Option A ties up 6 engineers in Y1, 3 after. Product estimates a
  one-quarter delay to embedded-insurance checkout at ~£400K gross margin.

## How we'll track actuals
- Azure resources tagged capability=customer-identity, decision=SRC-004
- AuthPilot invoices mapped to the same capability in the SaaS cost view
- People cost from Finance; reviewed monthly
- Re-baseline at month 12; flag any line more than 20% over plan
```

### Template 4: vendor due-diligence checklist

```markdown
# Vendor due diligence: NotifyHub enterprise tier (completed, month 3)

Owner: Principal architect   Security: Sanjay          Finance: Seema
Context: NotifyHub already used by customer communications on a team-level
contract that never had a security review. This review covers all usage.

## Security and compliance
- [x] SOC 2 Type II report, last 12 months, reviewed by Security
      (2 exceptions, both remediated)
- [x] ISO/IEC 27001:2022 certificate in date
- [x] Penetration test summary shared under NDA
- [x] Sub-processor list, with change-notification commitment (30 days)
- [x] Data residency: EU/UK processing available; confirmed in DPA
- [ ] Health data in policy documents: special-category clause NEEDED
      -> decided: health-related documents are not sent as attachments;
         messages link to the NexaCorp portal instead
- [x] Encryption at rest and in transit; customer-managed keys: NOT offered
- [x] Breach notification within 48 hours in contract

## Operational
- [x] Published SLA: 99.9% monthly; service credits defined
- [x] Status page and incident history (last 12 months reviewed)
- [x] Support tiers and escalation path to a named engineer
- [x] Rate limits and burst behaviour documented
- [x] Per-message delivery events available by webhook (MUST-HAVE)

## Commercial
- [x] Pricing tiers and overage rates in writing
- [ ] Renewal uplift cap -> negotiated to a fixed cap per year
- [x] Auto-renewal notice period: 90 days -> diarised 120 days ahead
- [x] No shortfall penalty in year 1
- [ ] Marketplace / consolidated billing option -> checked, not available

## Exit and portability
- [x] Full export of templates, opt-outs and delivery logs via API, no fee
- [x] Nightly export job feasible within rate limits
- [x] Termination assistance: 90 days at contract rates
- [x] Data deletion certificate on exit

## Company health
- [x] Funding and runway reviewed (Finance), customer references x2
- [x] Product roadmap briefing; no planned end-of-life of features we need

Outcome: PASSED with conditions (delivery webhooks, uplift cap, no
health-data attachments). Selected for all customer messages (SRC-003).
```

### Template 5: exit plan

```markdown
# Exit plan: customer identity on AuthPilot

- Linked decision: ADR-0031 / SRC-004
- Plan owner: Amit's team           Reviewed: yearly, and 6 months before renewal
- Last tested: month 15 (export and restore drill into a test tenant)

## Exit triggers (any one starts the plan)
1. Price increase above the agreed cap, or a material licensing change
2. Security incident at the provider affecting NexaCorp data
3. A required capability (e.g. passkeys policy, regional residency) unavailable
   for more than 2 quarters after formal request
4. Strategic change: NexaCorp decides on one identity platform for staff and
   customers (see the SRC-004 sensitivity analysis)
5. Change of ownership of the vendor

## Fallback target
Microsoft Entra External ID (scored second in SRC-004)

## What we must take with us
| Asset                         | Format             | How we get it            | Tested |
|-------------------------------|--------------------|--------------------------|--------|
| User profiles and attributes  | JSON via vendor API | Monthly export job      | Yes    |
| Credentials                   | Assume not exportable | Re-enrolment or passwordless migration | N/A |
| App registrations and flows   | IaC / config as code in Git | Already in repo  | Yes    |
| Sign-in and audit logs        | Streamed to Log Analytics | Continuous         | Yes    |

## How apps are protected from the switch
- All apps use OIDC discovery; switching = new issuer URL + client registration
- No direct calls to vendor-specific APIs outside the identity team's
  integration service

## Exit runbook (summary)
1. Stand up the fallback in parallel; mirror config from IaC
2. Migrate profiles in batches; credentials move via "migrate on next login"
   or passwordless re-enrolment
3. Switch apps one by one behind a feature flag; parallel run 60 days
4. Decommission; request deletion certificate; archive logs per retention

## Estimated exit cost and time (illustrative)
- 2 engineers x 2 quarters + parallel run = ~£120K; 6-9 months elapsed
```

The template library also has a filled exit plan for NotifyHub, built around the `notify-adapter`.

### Template 6: the one-page sourcing decision brief for executives

```markdown
# Decision: how NexaCorp sources customer login and customer messages

**Recommendation:** Do not build either engine. Extend AuthPilot (already
ours) to every customer login. Move every customer message onto NotifyHub,
behind a thin NexaCorp layer that keeps consent and proof of delivery
in-house.

**Why it matters to customers:** one login across app, broker portal and
renewals; reliable, provable delivery of policy documents.

**Money (5-year, illustrative):** login ~£1.2M bought vs ~£2.4M built;
messages ~£0.8M bought vs ~£1.0M composed on Azure and ~£1.5M built.

**People:** frees ~10 engineers in year 1 for embedded-insurance checkout.

**Risk:** vendor lock-in priced and planned (exit plans tested yearly);
regulatory proof of delivery stays under NexaCorp control.

**Decision needed from you:** approve the AuthPilot and NotifyHub
enterprise contracts, with the conditions listed in SRC-003 and SRC-004.
```

> **Try this Monday:** Pick the most expensive SaaS contract your team depends on, and write its exit plan in 45 minutes using Template 5. If you cannot fill in the "What we must take with us" table, you have found your biggest risk that has no price yet.

## The Microsoft and Azure ecosystem

The method works anywhere. In an Azure-based organisation like NexaCorp, this is where it meets real tools.

```mermaid
flowchart LR
  subgraph decide["Decide"]
    LX["EA repository<br/>LeanIX or Ardoq style"]
    GH["GitHub ADRs<br/>and sourcing scorecards"]
  end
  subgraph buyrent["Buy and rent"]
    MP["Azure Marketplace<br/>private offers"]
    EX["Microsoft Entra ID"]
    ACS["Azure Communication Services"]
    NH["Notification Hubs"]
  end
  subgraph track["Track and govern"]
    CM["Cost Management"]
    POL["Azure Policy"]
    DEF["Defender for Cloud"]
  end
  GH --> MP
  GH --> EX
  GH --> ACS
  ACS --> CM
  EX --> CM
  MP --> CM
  POL --> CM
  DEF --> LX
  CM --> LX
```

"I found an email tool on an expense claim," says Seema. "Somebody paid for it by credit card."

"If the vendor sells through the Marketplace, we can buy it there," says Ritu. "Then it's on the Azure invoice, and you see it next to everything else."

That is the first row. Read the others in the same way: which surprise does each one prevent?

| Concept in this chapter | Microsoft and Azure tooling | How NexaCorp uses it |
|---|---|---|
| **Buy through a consolidated channel** | **Azure Marketplace**, including **private offers** agreed with a publisher | Where a vendor sells through the Marketplace, buy there. Charges appear on the Azure invoice and in Cost Management, not on a separate credit card. |
| **Commitment-aware purchasing** | **Microsoft Azure Consumption Commitment (MACC)** | Some Marketplace purchases can count towards a MACC commitment (a promised spend) if the offer is eligible. Eligibility and terms differ by offer and agreement, so **check the current docs and your own agreement with Finance** before you rely on it. |
| **Buy, not build, for identity** | **Microsoft Entra ID** for staff identity and managed identities for services; **Microsoft Entra External ID** for customer and partner identity (CIAM) | Staff sign in with Entra ID, and services sign in with managed identities. Customer login stays on AuthPilot for now. Entra External ID scored second and is the named fallback in the exit plan, to be looked at again at AuthPilot's renewal. Azure AD B2C has been closed to new customers since 1 May 2025 and gets no new features (Microsoft says it is supported until at least May 2030). So External ID is the path for new customer-identity projects; **check the current docs** for product status. |
| **Rent commodity channels** | **Azure Communication Services** (email, SMS, voice, chat, and messaging channels such as WhatsApp, depending on region and feature) | The small Azure adapter behind `notify-adapter`: NexaCorp's tested exit path from NotifyHub, practised every year. Which channels exist and what the rules require (for example, sender registration) differ by country, so check the current docs. |
| **Rent push delivery** | **Azure Notification Hubs** | Push notifications to iOS and Android through Apple and Google push services. Part of the compose option, and of the exit path if NexaCorp ever leaves NotifyHub. |
| **Event triggers for messages** | **Azure Event Grid** or **Azure Service Bus** | Business events (payment failed, policy renewed) call the notification API. See [Messaging · Ch 7](#messaging-choosing) for choosing a broker. |
| **TCO tracking** | **Cost Management**: tags, cost allocation rules, budgets, exports (FOCUS-format exports are supported) | Every resource for a sourcing decision has `capability` and `decision` tags. Budgets send an alert at 80% of the running-cost line in the TCO sheet. People costs come from Finance and are joined in a workbook, because Cost Management sees cloud spend, not salaries. |
| **Early-stage estimates** | **Azure pricing calculator** and the **Azure TCO calculator** | Rough running-cost lines for the build and compose options. Treat calculator results as estimates and label them. |
| **Guardrails on what gets bought** | **Azure Policy** (allowed resource types, allowed locations) | It stops hidden deployments of services that are not approved in NexaCorp subscriptions. It does *not* stop SaaS paid by credit card, so add a finance check on expense claims. |
| **Vendor security posture** | **Microsoft Defender for Cloud**, and Defender for Cloud Apps for finding SaaS (check current licensing) | Find hidden SaaS in use, such as that email provider paid by credit card, and check the parts hosted on Azure. |
| **Application and vendor portfolio** | EA repository tools such as **SAP LeanIX** or **Ardoq** | Record each application, its vendor, contract dates, sourcing decision and exit plan. Features differ by product and edition, so check the vendor docs. |
| **Decisions as code** | **GitHub** (ADRs, issues, Discussions, Projects) or **Azure Boards** | Scorecards are kept next to the ADR that records the decision. The renewal date is an issue with a due date 120 days before the notice period. |

> 🔗 **Deep dive:** To learn why identity is the centre of NexaCorp's security model, see [Services · Ch 10 · Identity is the new perimeter](#services-security/h-identity-is-the-new-perimeter). To learn how services prove who they are to each other after customers sign in, see [Services · Ch 10 · Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service). [Chapter 6 · FinOps and cloud economics on Azure](#ea-finops) follows the running costs of these decisions month by month.

> **Watch out!** Buying through the Marketplace does not remove the need for due diligence. A Marketplace listing tells you how you will be billed. It does not tell you how the vendor handles your data. Sanjay's checklist applies however you buy.

> **Try this Monday:** In Cost Management, filter last month's costs by publisher type, to separate Marketplace from Azure services. Then ask Finance for SaaS charges on expense claims and company cards. The difference between the two lists is your map of hidden SaaS.

## War stories

Three stories, and in each one everybody was happy at first. Look for the moment when the real bill arrived.

> [!CAUTION]
> Open source is free to get, not free to run. Count the care it needs, and who will help at 3 a.m.

> **War story: the auth server that outlived its authors.** A payments company built its own OAuth server in year 2, "because the vendors didn't support our flows". It worked well. By year 5, all three original authors had left. A bank partnership needed a new standard flow, and nobody understood the token-signing code well enough to change it safely. The company spent nine months, and a large consultancy bill, moving to a product that supported the flow from the start. The lesson NexaCorp took: **the true cost of a build arrives when its authors leave**. So model that year, not year 1.

> **War story: the notification vendor and the regulator.** An insurer moved all customer messages to a popular SaaS for many channels. It went live in three weeks and everyone celebrated. Two years later, a regulator asked the insurer to prove that a group of customers had received certain renewal notices. The vendor kept delivery logs for only 90 days. The insurer could prove that it had *asked* for messages to be sent, but not that they had arrived. Fixing this cost more than the platform. That is why NexaCorp gives evidence a weight of 20, and why the delivery-event webhook is a must-have in the NotifyHub contract.

> **War story: the open-source fork nobody owned.** A team used an open-source workflow engine, then changed it "just once" to add a feature for separate customers. Three upstream releases later, their change clashed with a security fix. The team stayed on the old version for 14 months, until a penetration test (a friendly attack test) found the known weakness. Fixing it took two engineers a quarter. NexaCorp's rule about private forks, "contribute upstream, use extension points, or don't adopt", comes from stories like this.

## Interview corner

An interviewer listens to the order of your steps: first the customer, then the market, then the money. The name of a product comes last.

These questions are covered more fully, with model answers, in [Interview bank · Tier 2, FinOps, build vs buy, strategy and modernisation](#ea-interview-tier2).

**Q1. How do you decide whether to build or buy a capability?**

I start with two questions. Is this core, meaning a reason customers choose us? And how mature is it: genesis, custom, product or commodity?

- Build core capabilities that are not yet products.
- Buy products.
- Rent commodities.
- Compose when you have rules of your own that no product covers.

Then I check with a five-year TCO that includes people, opportunity cost and exit. I use a weighted matrix whose weights were agreed before scoring. I finish with a sensitivity analysis, so stakeholders can see what would change the decision.

**Q2. A senior engineer says, "We could build auth in two weeks." How do you respond?**

I respect the skill and change the question. The first two weeks give the demo. The real cost is in years 2 to 5: account recovery, MFA (multi-factor sign-in), bot attacks, passkeys, audit evidence, changing keys and the on-call rota.

I ask them to add year 2 maintenance, a named owner for year 3, and ten features a mature product has that the plan does not. Then I show the TCO. At NexaCorp the gap was about £1.2M over five years, before opportunity cost. Identity is the product company's core and our context.

**Q3. How do you manage vendor lock-in?**

I treat it as a choice with a price, not something to avoid at any cost. I check the five parts: data, interfaces, skills, contract and process. I prefer open standards at the joins, such as OIDC for identity.

I ask for export rights, help at the end of the contract and limits on renewal prices.

I add a layer only for private, widely used interfaces with a realistic reason to switch. I write an exit plan with triggers, test the data export every year, and keep exit money in the TCO.

**Q4. What are the risks of adopting open source in a regulated enterprise?**

There are four:

- community health (bus factor, how often it releases, response to security reports);
- licence (copyleft duties and changes to source-available licences);
- support (who you call at 3 a.m.);
- forking (private changes that block upgrades).

To reduce them: use automatic health signals such as the OpenSSF Scorecard, a licence policy, and commercial support or managed open source for critical parts. And do not allow private forks without an ADR and an owner.

**Q5. Two VPs disagree about a vendor decision. How do you resolve it with a decision matrix?**

I fix the weights before scoring, with both VPs in the room. If they disagree on weights, I run both sets and show the result. Often the disagreement depends on one criterion, as NexaCorp's notification decision depended on the audit trail.

I take that criterion to the person who owns that risk (compliance, security or Finance) and let them set it. The matrix turns a fight about answers into a talk about values.

## Check your understanding

1. **Identity is mission-critical for NexaCorp. Does that make it core?**

<details><summary>Answer</summary>

No. Critical means it must work. Core means customers choose you for it. Critical context should come from someone for whom it is core.

</details>

2. **Which two TCO lines are left out most often?**

<details><summary>Answer</summary>

The maintenance tail of a build (often 40–60% of the year 1 build, every year) and the exit cost of a purchase.

</details>

3. **What happens if you agree the weights after seeing the scores?**

<details><summary>Answer</summary>

People choose weights that make their favourite win, without noticing. The matrix becomes an excuse, not a decision.

</details>

4. **NotifyHub cannot send delivery events by webhook after all, and message volume grows ten times. Which option wins now?**

<details><summary>Answer</summary>

Compose on Azure channels: 390 against NotifyHub's 360 in the sensitivity table. That is why the webhook became a must-have in the contract.

</details>

5. **When is it worth wrapping a vendor in your own interface?**

<details><summary>Answer</summary>

Only when all three are true: the vendor interface is private, many callers use it, and you can name a realistic reason to switch within five years. Never wrap a standard such as OIDC.

</details>

## Key takeaways

- **Core vs context** decides *whether* to build: build only what makes customers choose you. Critical is not the same as core.
- **Evolution** decides *how* to get it: build genesis and custom capabilities, buy products, rent commodities, and compose when you have rules that a product cannot cover.
- **TCO is five years, not one bill.** Include fully loaded people, maintenance, security, on-call, compliance evidence, integration, customisation, opportunity cost and exit.
- **Open source is free as in puppy.** Check community health, licence, support and fork risk. Prefer managed open source for critical context.
- **Lock-in is a price.** Use standards at the joins, contract clauses, tested exports, and extra layers only where they are worth it.
- **Weights before scores, then sensitivity.** Show which assumption would change the decision, and let the owner of that risk set it.
- **Watch both traps.** "We'll just build a small one" and "buy, then customise to death" are opposites, and the same questions cure both.
- **Make it self-service.** Limits and templates let teams decide most cases alone. The architecture function reviews only the big ones that cannot be undone.

## Next steps

- [Chapter 5 · Technology strategy, tech radar and roadmaps](#ea-tech-strategy)
- [Chapter 6 · FinOps and cloud economics on Azure](#ea-finops)

## Sources

- Geoffrey A. Moore, *Dealing with Darwin: How Great Companies Innovate at Every Phase of Their Evolution* (2005): core vs context, and mission-critical vs supporting.
- Simon Wardley, *Wardley Maps* (published free online and on Medium), and learnwardleymapping.com: evolution stages Genesis, Custom-built, Product (+rental) and Commodity (+utility).
- Thoughtworks Technology Radar (thoughtworks.com/radar): published twice a year, with Adopt, Trial, Assess and Hold rings.
- Matthew Skelton and Manuel Pais, *Team Topologies* (2019): platform teams and X-as-a-Service interactions for bought and composed capabilities.
- Tanya Reilly, *The Staff Engineer's Path* (2022), and Will Larson, *Staff Engineer: Leadership Beyond the Management Track* (2021): writing decisions and influencing without authority.
- Open Source Initiative (opensource.org), the Open Source Definition and approved licences; SPDX licence list (spdx.org/licenses).
- OpenSSF Scorecard (github.com/ossf/scorecard) and CHAOSS community health metrics (chaoss.community).
- FinOps Foundation (finops.org): the FinOps Framework and the FOCUS specification.
- Microsoft Learn: Microsoft Entra External ID overview; Microsoft Entra ID. Azure Communication Services overview; Azure Notification Hubs overview. Azure Marketplace private offers and Azure consumption commitment benefit. Cost Management (tags, cost allocation, exports); Azure pricing and TCO calculators.
- Microsoft Learn: Cloud Adoption Framework (Strategy and Plan methodologies) and Azure Well-Architected Framework (Cost Optimization pillar).
- Michael Nygard, "Documenting Architecture Decisions" (2011), and adr.github.io: ADR format used to record each sourcing decision.
