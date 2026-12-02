---
title: Chapter 4 · Build vs buy vs open source
track: Enterprise Architecture
date: 2026-12-02
summary: Two teams want to build their own notification and auth engines while two vendors promise magic; learn to separate core from context, read the Wardley evolution axis, model five-year TCO in pounds, judge open source honestly, price lock-in, and run a weighted decision matrix whose weights are agreed before anyone scores.
---

## In short

Every capability NexaCorp needs can be **built**, **bought**, **rented** or **composed** from open source. The question is never "which is cheaper this year". It is "where should NexaCorp spend its scarce engineering attention for the next five years?"

- **Core vs context.** Build only what makes customers choose NexaCorp over a competitor. Everything else is context: it must work, but nobody buys insurance from you because your login page is hand-made.
- **Evolution.** Capabilities drift from novel to commodity over time. Build what is still genesis or custom, buy what has become a product, and rent what has become a utility.
- **Total cost of ownership (TCO).** The licence or the first build sprint is the tip of the iceberg. Model five years: people, run, security, on-call, integration, customisation and exit.
- **Open source** is "free as in puppy". It is free to adopt and costly to care for. Check community health, licence risk and who you will call at 3 a.m.
- **Lock-in is a price, not a sin.** Pay it on purpose, write down the exit, and build abstractions only where they pay for themselves.
- **Decide with a weighted matrix,** but agree the weights *before* anyone scores, then run a sensitivity analysis to find the tipping points.

NexaCorp's outcome in this chapter is to **refuse** both home-grown engines. Customer identity stays **bought** (AuthPilot, already licensed for the SMB app, extended to every customer login). Notifications are **bought** too (NotifyHub), behind a **thin NexaCorp-owned layer** that keeps consent records and proof of delivery in-house. Every one of those decisions comes with a written exit plan.

## The organisational crisis

### Month 3, Monday: two proposals before nine o'clock

You have been NexaCorp's principal architect for nine weeks. The ADR repository from [Chapter 3](#ea-adr-rfc) is live, and people are starting to use it. Then, on Monday morning, two proposals arrive in it within twenty minutes of each other.

The first comes from Nitin Ahluwalia's Commerce group. It is titled **"RFC-014: NexaNotify, a unified notification engine"**. Commerce sends payment receipts, failed-payment warnings, policy documents and renewal reminders. Today these go out through NotifyHub, the notifications SaaS the customer communications team already pays for, *plus* three in-house senders, including Commerce's own `payment-notifications` service. Chapter 2's heatmap marked that duplication "retire in-house, use NotifyHub". Commerce disagrees: NotifyHub "can't do what we need", so the RFC proposes replacing everything with a new service, built by four engineers over two quarters, with:

- its own template language;
- a preference centre;
- retry logic;
- SMS and push adapters;
- an admin UI.

The second comes from Mohit Chawla's team. It is titled **"RFC-015: NexaAuth, our own identity service"**. Mohit's team is still sore about the payment-service duplication from Chapter 2, where their service is the one being retired. They want to own something properly, and they have found a real problem: NexaCorp has three login systems. These are:

- the SMB customer app, on AuthPilot, an identity SaaS the SMB product team licensed two years ago;
- the broker portal, with a home-grown login;
- an old session-cookie login inside LedgerOne.

The RFC proposes six engineers, "two quarters, maybe three", and a custom OAuth 2.0 and OpenID Connect server to replace all three, "so we control the customer experience end to end".

Saurabh Kohli, the senior engineer you mentor, has already commented on RFC-015:

> "Auth is just JWTs and a users table. I could build the core in a fortnight. Every vendor we've used has been slow, expensive and wrong."

### Thursday: the vendor demos

Gayatri Khanna, VP Product, has been talking to the two incumbent vendors about their enterprise tiers. She books two demos in the boardroom.

**NotifyHub** demos first. A slick sales engineer creates a multi-channel campaign in four minutes:

- email, SMS, push and WhatsApp;
- with a drag-and-drop template editor;
- and a dashboard with delivery rates.

"Move everything onto our enterprise tier and you're live in two weeks," he says. "Most customers never write a line of code."

**AuthPilot** follows. Its enterprise tier offers passwordless login, social sign-in, bot protection, step-up authentication for payments and a "fully white-labelled" login page for every app. "Your developers will never think about identity again."

Gayatri is delighted. "That's what I want. Speed. Why would we spend a year building what these people already sell us?"

Jagdish Naidu, the CISO, is not delighted. Today's contracts were signed by individual teams, and nobody did a proper security review of either vendor. Afterwards, in the corridor, he asks you some hard questions:

- "Where does AuthPilot store our customers' credentials?"
- "Who are its sub-processors?"
- "What happens to our PCI DSS scope if step-up authentication for card payments runs through a third party?"
- "And has anyone read NotifyHub's data processing agreement? Policy documents contain personal data. Some contain health data for the income-protection product."

On Friday, Kamini Sarin, the CFO, sends you one line: "I have two RFCs asking for ten engineers and two vendors asking for bigger multi-year contracts. Which one is cheaper?"

### Why this one is yours

Sushant Grover, the CTO, forwards Kamini's email with a note:

> "Don't decide for them. Give them a way to decide that they'll use again without you. And please don't produce another 40-page document."

That note is the brief for this chapter. Teams at NexaCorp do not lack opinions about build vs buy. What they lack is a **shared, repeatable way to decide**, one that:

- separates what makes NexaCorp special from what merely has to work;
- counts the whole cost, not the visible cost;
- treats open source and SaaS with the same honesty;
- makes lock-in an explicit, priced choice;
- produces a decision that the people who lose the argument can still respect.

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
  F --> I["Kamini asks<br/>why costs keep rising"]
  G --> I
  H --> I
```

> **Aha!** All three routes in that diagram end in the same place: a cost nobody planned for. The method you're about to build doesn't favour building or buying. It favours *seeing the whole bill before you sign up for it*.

## The framework in plain English

### Core vs context: you cook the food, you rent the electricity

A good restaurant **cooks its own food**. That is why people come. It does not generate its own electricity, weave its own napkins or write its own card-payment software. Those things must work perfectly, since a power cut closes the restaurant, but no diner has ever chosen a restaurant for its excellent electricity.

Geoffrey Moore gave this idea its business language in *Dealing with Darwin* (2005):

- **Core** is whatever differentiates you in the eyes of customers, the thing that wins deals. Do it better than anyone else.
- **Context** is everything else. Do it well enough, efficiently and with as little management attention as possible.

Moore adds a second axis: **mission-critical or not**. Some context is critical; if identity goes down, NexaCorp is down. Being critical does not make a capability core. That is the most common confusion in build-vs-buy debates: *"It's critical, so we must build it."* No. It's critical, so you must **source it from someone who treats it as their core**.

> **Aha!** Identity is AuthPilot's core and Microsoft's core. It is NexaCorp's context. When you buy identity, you are hiring a whole company whose survival depends on getting identity right. When you build it, you are asking six engineers to be better at it than those companies, as a side job.

Here is NexaCorp's first rough core and context map. It came out of a ninety-minute workshop with Gayatri, Nitin and Tanuja Rege (Head of Data), built on the capability map from [Chapter 2](#ea-capabilities):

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

1. **Notifications landed in mission-critical context, not core.** But one *part* of notifications is close to core: the regulated audit trail that proves a customer received their policy documents and renewal notices. Whoever delivers the messages, NexaCorp must own that evidence. You'll see that split again shortly.
2. **The payments ledger landed in context, not core.** NexaCorp differentiates on the *combined* payments-plus-insurance flow, not on double-entry bookkeeping. This reframed the Chapter 2 argument about the two payment services: neither team was building something customers choose NexaCorp for.

> **Watch out!** Core vs context is not a judgement on people. Engineers working on context are not doing lesser work. The aim is to point the *custom-building* effort, the scarcest thing you have, at core. Context still needs excellent engineers to integrate, operate and secure what you buy.

### Wardley intuition: everything drifts from left to right

Simon Wardley's mapping adds the dimension that core vs context lacks: **time**. Every capability evolves through four stages:

| Stage | What it feels like | Example in 2026 | Sensible sourcing |
|---|---|---|---|
| **Genesis** | Novel, uncertain, few people understand it, the rules change monthly | NexaCorp's AI-assisted claims triage for micro-businesses | **Build**, in small experiments, and expect waste |
| **Custom-built** | A few organisations have it, each built differently, and it gives an edge | SMB risk pricing from payments data | **Build** and own, or partner closely |
| **Product (+rental)** | Several vendors sell it, features converge, and comparison sites exist | Customer identity, notification platforms, claims platforms | **Buy** a product and configure it, don't rebuild it |
| **Commodity (+utility)** | Standardised, metered, boring, and you notice it only when it breaks | Compute, storage, email and SMS delivery, DNS | **Rent** as a utility and pay per use |

The intuition is simple: **match how you source a capability to how evolved it is.** Building a commodity wastes money: it is like generating your own electricity. Buying a genesis capability doesn't work either. No product exists yet, so you end up paying a vendor to do your R&D, and they keep the IP.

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

Now combine the two ideas. Put **evolution** on one axis and **core vs context** on the other, and you get the picture you will draw on every whiteboard for the rest of the year:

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

Read the four quadrants like this:

- **Top left, build and own.** This is NexaCorp's risk pricing and embedded checkout. This is where Nitin's and Mohit's engineers *should* be spending their creativity.
- **Top right, buy the product and differentiate on top.** The capability has become a product, but how you *use* it is distinctive. An example is a bought claims platform with NexaCorp's own triage rules layered on top.
- **Bottom right, rent.** Email delivery, SMS, compute. Nobody should be writing an SMTP server in 2026.
- **Bottom left, partner, wait or experiment.** Novel but not differentiating. Usually the right move is to wait for the market to produce a product.

> **Aha!** Notifications split in two on the map. *Delivery* (sending an email or SMS) is a commodity. The *regulated audit trail* (proving that a customer got the right document at the right time, under the right rules) sits near the middle. That split is the seed of the decision later in this chapter: buy the delivery, own the evidence.

> **Watch out!** A Wardley map is a thinking tool, not a measurement. Two smart people will place "payments ledger" in different spots, and the argument between them is the valuable part. If a map is presented as fact with two decimal places, someone has missed the point. The coordinates above are workshop judgements.

### Build, buy, rent, and the fourth verb: compose

Most build-vs-buy debates offer two options, which is one too few. In practice there are four:

| Verb | What it means | NexaCorp example | You own |
|---|---|---|---|
| **Build** | Your engineers write and run it | Risk pricing engine | Everything: code, run, security, roadmap |
| **Buy** | Licence a product, configure it, run it or have it hosted | ClaimFlow claims platform | Configuration, integration, data and the contract |
| **Rent** | Consume a metered utility or managed service | Azure Communication Services for SMS | The usage, and your side of the API |
| **Compose** | Build a thin, differentiating layer on top of bought or rented parts | A NexaCorp adapter, consent store and delivery-evidence store in front of NotifyHub | The thin layer and the seams |

**Compose** is where most mature enterprises end up for mission-critical context. You own the *thin* part that encodes your rules, such as regulatory evidence, consent and routing. You buy or rent the *thick* part, such as delivery, templates, carrier relationships and deliverability. The skill is keeping the thin part thin. Notice that "buy" and "compose" are not rivals: most good buys are composed, with a small owned layer at the seam.

> 🔗 **Deep dive:** The same build-vs-buy question applied to messaging and workflow engines is worked through in [Services · Interview · Principal · Q42 Build vs buy](#services-interview-principal/h-q42-build-vs-buy-should-swiftbite-build-its-own-messaging-workflow-or-orchestration-platform). Messaging's outbox chapter shows the compose habit at library level, in [Messaging · Ch 3 · Buy, do not build? The library options](#messaging-outbox/h-9-buy-do-not-build-the-library-options).

### TCO: the iceberg under the price tag

Kamini asked "which one is cheaper?". The honest answer is that nobody at NexaCorp had ever counted the whole cost of *either* option. Total cost of ownership is the **full cost of a choice across its realistic life**, usually three to five years. Under each option sits a large hidden part.

**Building costs you:**

- **People.** This is the build team, then the team that maintains it forever. Use fully loaded cost: salary, employer taxes, pension, equipment and management overhead.
- **Opportunity cost.** What those engineers would have built instead. It's usually the biggest number, and it never appears on an invoice.
- **Run.** Compute, storage, databases, logs, Key Vault, backups and non-production environments.
- **Security.** Threat modelling, penetration tests, dependency patching, secrets rotation, incident response and evidence for SOC 2 and PCI DSS.
- **On-call.** Somebody's phone rings at 3 a.m. when login fails. This shows up as rota allowances, burnout and attrition.
- **Compliance evidence.** The auditor wants proof of how *your* auth server stores passwords, rotates keys and logs access.

**Buying costs you:**

- **Licences or consumption.** Per user, per message, per tenant. They usually rise with growth, and sometimes with renewal leverage.
- **Integration.** Wiring the product into your systems, migrating data and users, and testing.
- **Customisation.** The flows, templates, extensions and plugins that make it fit, plus the cost of re-testing them on every upgrade.
- **Run and admin.** Someone owns the vendor relationship, the configuration, access reviews and incident escalation.
- **Vendor assurance.** Security questionnaires, SOC 2 report reviews, DPA negotiation and annual reassessment.
- **Exit.** The cost of leaving one day: data export, user migration, contract notice and a parallel run.

> **Watch out!** Two figures get left out of TCO models more than any others. One is the **maintenance tail of a build**: year 2 onwards usually costs 40–60% of the year 1 build, every year, forever. The other is the **exit cost of a buy**. A model without both is a sales document, not a TCO.

#### The worked model: customer identity, five years

The figures below are **illustrative**. They show the method, not real vendor prices. The assumptions are:

- a fully loaded engineer costs **£95K** a year;
- NexaCorp has about 180,000 monthly active customer identities today, growing about 20% a year;
- "buy" means extending AuthPilot, which already runs the SMB app's login, to every customer login. Microsoft Entra External ID was modelled in the same way and came out at about £1.3M, close enough that TCO alone does not separate the two buy options.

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

Buying costs about **£1.24M** over five years, or **£1.36M** with an exit set aside. Building costs about **£2.41M**. That is a **gap of about £1.2M before opportunity cost**.

Then add opportunity cost. Gayatri estimates that a one-quarter delay to embedded insurance at checkout, which those six engineers would otherwise help ship, is worth about **£400K of gross margin** (illustrative). That figure never appears on any invoice, but it is real.

Here is where the build money goes. People dominate, as they always do:

```mermaid
pie
  title Build NexaAuth, 5-year TCO by line, £K, illustrative
  "People" : 1710
  "Security" : 300
  "Run" : 168
  "On-call" : 135
  "Compliance evidence" : 100
```

> **Aha!** 71% of the build cost is people. So the real question behind "build or buy?" is "what should these six engineers be doing for the next five years?" Put that way, Mohit's team saw the problem themselves.

#### The worked model: notifications, five years

Notifications have three realistic options:

- **A, build** a full NexaNotify engine, replacing NotifyHub and the in-house senders;
- **B, buy NotifyHub** for every customer message, behind a thin NexaCorp adapter that keeps the consent master and the delivery evidence in NexaCorp's own stores;
- **C, compose on rented channels**: a thin in-house layer (templates, preferences, audit trail) on Azure Communication Services for email and SMS and Azure Notification Hubs for push.

Channel fees are the per-email and per-SMS costs. Options A and C pay them at cost. NotifyHub's enterprise tier bundles them into the licence, with a margin, which is normal for this kind of platform.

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

Option B is the cheapest, largely because NexaCorp already uses NotifyHub and its enterprise tier bundles the channel fees. But cheap isn't the decision. Commerce's real objections were about **control** (who owns consent and preferences) and **evidence** (can NexaCorp prove delivery to a regulator years later?), not cost. Gayatri, meanwhile, cares most about time. That set of trade-offs is exactly what the decision matrix is for.

> 🔗 **Deep dive:** For the method of turning platform choices into honest cost comparisons, see [Services · Ch 8 · Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see) and [Messaging · Ch 7 · The honest cost method](#messaging-choosing/h-the-honest-cost-method). For the engineering inside a notification pipeline (fan-out, retries, quiet hours), see [System Design · Case 3 · The notification pipeline](#sd-case-news-feed/h-deep-dive-8-the-notification-pipeline).

> **Mini-challenge:** Saurabh says the build TCO is unfair: "Once it's built, three engineers is overkill. One could run it." Rerun the identity build model with **one** maintainer from year 2. Does build beat buy?

<details><summary>Answer</summary>

One maintainer costs £95K a year in years 2–5, instead of £285K. That saves £190K × 4 = £760K, which brings build to about **£1.65M**. Buy is still about **£1.24M**, or **£1.36M** with the exit provision. Build still loses, and the *risk* rises sharply.

- One person is a single point of failure for every login at NexaCorp.
- They can't keep up with new attack patterns, passkeys, regulatory changes and SOC 2 evidence alone.
- The on-call rota for a one-person service is not a rota.

The useful lesson for Saurabh: when an argument needs heroic assumptions to win, the assumptions are the risk.

</details>

### Open source: free as in puppy

Open source is the third path, and teams often treat it as "buy without the bill". It's not. The usual joke says open source is **free as in speech, free as in beer, or free as in puppy**. A puppy costs nothing to adopt. Then it needs feeding, training and vet bills for fifteen years.

When a team at NexaCorp wants to adopt a significant open-source component, such as a self-hosted identity server, a notification framework or a workflow engine, it answers four questions.

#### 1. Is the community healthy?

A project with one maintainer and an enthusiastic README is a liability. Look at:

- **Maintainers and bus factor.** How many people can merge and release? Are they employed by more than one organisation?
- **Release cadence.** Regular releases, with security fixes backported to supported versions?
- **Issue and PR responsiveness.** Do security reports get a reply within days?
- **Governance.** Is it a foundation project (Apache, CNCF, Linux Foundation, OpenJS), or controlled by a single company?
- **Signals you can automate.** The OpenSSF Scorecard checks things like branch protection, signed releases and dependency pinning. The CHAOSS project defines community health metrics.

#### 2. What does the licence actually allow?

| Licence family | Examples | What it means for NexaCorp |
|---|---|---|
| **Permissive** | MIT, Apache 2.0, BSD | Use, modify and ship freely with attribution. Apache 2.0 adds an explicit patent grant. Usually fine. |
| **Weak copyleft** | LGPL, MPL 2.0 | Changes to the library itself must be shared. Linking is usually fine. Needs a lawyer's glance. |
| **Strong copyleft** | GPL v2 and v3 | Distributing software that includes it can oblige you to release your source. Fine for internal tools, but needs review for anything shipped. |
| **Network copyleft** | AGPL v3 | Offering it *as a network service* can trigger the source obligation. Many enterprises review this one case by case. |
| **Source-available** | BUSL, SSPL, Elastic License, RSAL | **Not open source** by the OSI definition. Restricts competing commercial use. Read every clause. |

> **War story:** Licence risk is not theoretical. Several widely used projects have changed licence in recent years:
>
> - **Elasticsearch** moved away from Apache 2.0 in 2021, and the community forked it as **OpenSearch**.
> - **Terraform** moved to the Business Source License in 2023, and the community forked it as **OpenTofu**.
> - **Redis** moved to source-available licences in 2024, and the community forked it as **Valkey**.
>
> Some of these projects later added an open-source licence option back. In every case, enterprises had to decide quickly: stay, pay or follow the fork. Check each project's current licence before you rely on it.

#### 3. Who supports it at 3 a.m.?

The options run from cheapest to most expensive in money, and in the opposite order in risk:

1. **Community only.** GitHub issues and goodwill. Acceptable for non-critical tooling.
2. **Your own experts.** You become a de facto maintainer. Budget for it, and contribute fixes upstream so you are not running a private fork.
3. **Commercial support** from the project's company or a third party, under an SLA.
4. **Managed open source.** A cloud provider runs it for you, such as Azure Database for PostgreSQL, Azure Managed Redis or Azure Kubernetes Service. You get the open standard *and* someone else's pager.

> **Aha!** Managed open source is often the sweet spot for context capabilities. You keep the **portability of the open interface** (PostgreSQL wire protocol, Kubernetes APIs, the Redis protocol). You **rent the operations**. Your exit plan is "run the same open software somewhere else", which is one of the cheapest exits there is.

#### 4. Will you fork it?

Forking an open-source project to add "just one feature" is the open-source version of the customisation trap. Every upstream release becomes a merge exercise, and within two years you are maintaining a private distribution. The rule at NexaCorp is: **contribute upstream, use extension points, or don't adopt.** A private fork needs an ADR and a named owner.

Here is the lifecycle NexaCorp now tracks for every significant open-source dependency:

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

> 🔗 **Deep dive:** For licensing and IP safety when AI tools generate or suggest code, see [Agentic SDLC · Ch 9 · IP and licensing safety](#agentic-enterprise/h-ip-and-licensing-safety).

### Vendor lock-in is a price, not a sin

Saurabh's strongest argument for NexaAuth is lock-in: "If we buy AuthPilot, they own us. Every renewal, they'll raise the price, and we can't leave."

He's right that lock-in is real. He's wrong that building avoids it. **Every choice locks you into something.**

- Build locks you into your own team. You depend on their availability, their knowledge and their willingness to stay.
- Open source locks you into a community and its licence decisions.
- Buying locks you into a vendor's roadmap, pricing and data formats.

The useful question is not "how do we avoid lock-in?" It is: **"What will it cost to leave, and is the value we get while we stay worth that cost?"** Lock-in is the price you pay for the vendor's value, so pay it on purpose.

Lock-in has five ingredients. Check each one:

| Ingredient | The question | Identity example | Notifications example |
|---|---|---|---|
| **Data** | Can we get all our data out, in a usable format, with no fee or delay? | Can we export user records *and* password hashes in a known algorithm? | Can we export templates, preferences and the delivery audit log? |
| **Interfaces** | Do our systems call the vendor's own API or an open standard? | OIDC and OAuth 2.0 are standards, so apps stay portable | A proprietary send API means every caller is coupled to the vendor |
| **Skills** | Does the knowledge transfer elsewhere? | Identity protocols transfer; one vendor's policy language does not | A template language is vendor-specific |
| **Contract** | Notice periods, auto-renewal, termination assistance, price caps | 12-month auto-renewal with 90 days' notice | Volume commitments with shortfall penalties |
| **Process** | How many workflows and people depend on the vendor's console? | The helpdesk lives in the vendor's admin UI | Marketing builds campaigns in the vendor's editor |

> **Aha!** The cheapest lock-in protection for identity costs nothing extra: **insist that every application uses OIDC and OAuth 2.0**, never the vendor's own SDK quirks. The standard *is* the abstraction. If you have to switch identity providers, apps change a metadata URL and a client registration, not their code.

> 🔗 **Deep dive:** For how to talk about a cloud provider's managed services without sounding locked in, see [System Design · Talking about Azure without sounding vendor-locked](#sd-interview-framework/h-talking-about-azure-without-sounding-vendor-locked).

#### Exit strategies, from cheapest to most expensive

1. **Data portability clauses and regular exports.** Export the data monthly in a documented format and *test the import somewhere else* once a year. An export you have never restored is a hope, not a plan.
2. **Standards at the seams.** Use OIDC for identity, SMTP or standard webhooks where possible, OpenTelemetry for telemetry and SQL for data.
3. **Contract clauses.** Ask for termination assistance, a price-increase cap at renewal, data return and deletion certificates, notice periods you can live with, no shortfall penalties in year 1, and the right to audit or receive an annual SOC 2 Type II report.
4. **A thin abstraction, only where it pays.** Use a port-and-adapter layer when the vendor API is proprietary, used by many callers, and likely to change. Don't wrap a standard. That adds code without adding exit value.
5. **Escrow.** Source code escrow with a third party, released if the vendor fails. It's useful for smaller vendors of critical software you host yourself. It's nearly useless for multi-tenant SaaS, because you would receive code but not the operational capability to run it.
6. **A parallel-run capability.** For the most critical systems, keep the ability to run old and new side by side during an exit. It's expensive, so reserve it for systems where failure is catastrophic.

Here is the abstraction NexaCorp chose for notifications. Callers depend on NexaCorp's **own** notification contract, served by a small `notify-adapter` service. No team calls NotifyHub directly. Consent records are mastered in NexaCorp's database, and every delivery event NotifyHub reports is copied into NexaCorp's own evidence store. A second, deliberately small adapter for Azure Communication Services is the tested exit path. It is exercised in a yearly drill, so leaving NotifyHub is a configuration change plus template migration, not a rewrite of twenty services.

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

> 🔗 **Deep dive:** The port-and-adapter shape behind this design is covered in [Design Patterns · Ch 1 · Hexagonal architecture (ports and adapters)](#dp-layered-hexagonal-clean/h-pattern-hexagonal-architecture-ports-and-adapters). Translating a vendor's model at the border is covered in [Design Patterns · Ch 6 · Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer). For federation through open identity standards, see [Design Patterns · Ch 12 · Federated Identity](#dp-ops-security/h-pattern-federated-identity).

> **Ivory tower alert:** "Abstract every vendor behind our own interface" sounds prudent. In practice it doubles your integration work, hides the vendor's best features behind a lowest-common-denominator API, and the abstraction itself becomes a home-grown product to maintain. NexaCorp's rule is to abstract only when **all three** are true: the vendor interface is proprietary, many callers use it, and you can name a realistic reason to switch within five years.

#### Vendor due diligence, as a conversation rather than a questionnaire

Jagdish's corridor questions became a proper due-diligence process. The trick is to *start* it in parallel with the commercial conversation, not after Gayatri has fallen in love with the demo.

```mermaid
sequenceDiagram
  participant G as Gayatri, VP Product
  participant Y as You, architect
  participant J as Jagdish, CISO
  participant K as Kamini, CFO
  participant V as NotifyHub sales
  G->>Y: We want NotifyHub for everything, live in two weeks
  Y->>G: Agree the decision weights with Jagdish first
  Y->>V: Send due-diligence pack and exit questions
  V-->>J: SOC 2 Type II report, sub-processors, DPA
  J->>Y: Data residency OK in EU, health data needs a clause
  V-->>K: Pricing, volume tiers, renewal terms
  K->>Y: Year 3 price uplift is uncapped
  Y->>V: Ask for a cap, export rights and termination help
  V-->>Y: Cap agreed, nightly export, delivery events by webhook
  Y->>G: Scorecard and TCO ready for the decision meeting
```

### The weighted decision matrix, and why weights come first

Now you have the ingredients: core vs context, evolution, TCO, open-source health and lock-in. A **weighted decision matrix** brings them together into one transparent comparison. It works in five steps.

1. **List the options.** Always include at least three. A two-option matrix is usually a disguised yes-or-no vote.
2. **Agree the criteria and their weights *before* anyone scores the options.** This is the step that makes the matrix honest. Once people have seen the scores, they will unconsciously choose weights that make their favourite win.
3. **Score each option against each criterion** from 1 to 5, using written anchors: "5 means live in under a month, 1 means more than two quarters". Several people score independently, then compare notes.
4. **Multiply and add.** Weighted score = sum of score × weight.
5. **Run a sensitivity analysis.** Ask which weights or scores would have to change to flip the decision. If a small, plausible change flips it, the decision is close, so say so and decide on other grounds. If no plausible change flips it, decide and move on.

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

Jagdish, Gayatri, Mohit, Saurabh and you agreed these weights on a Tuesday, before anyone had scored anything. Scores run from 1 to 5. The maximum weighted score is 500.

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

AuthPilot scores 5 on time to value because it already runs the SMB app's login. Entra External ID would mean a new integration and moving the SMB app's users as well.

**Sensitivity analysis.** Mohit argued that customer-experience flexibility matters more than TCO. Ankita asked what happens if NexaCorp decides it wants one identity platform for staff and customers. The group tested both.

| Scenario | Build | AuthPilot | Entra External ID | Winner |
|---|---|---|---|---|
| Agreed weights | 235 | 405 | 365 | AuthPilot |
| Flexibility 20, TCO 10 | 265 | 405 | 355 | AuthPilot |
| One identity platform for staff and customers: fit 20, time 5, AuthPilot's fit re-scored 3, Entra's 5 | 245 | 375 | 395 | Entra External ID |
| AuthPilot renewal uplift uncapped: its TCO score drops to 3 | 235 | 385 | 365 | AuthPilot |

The sensitivity table told the room two things:

- **Build never wins under any plausible weighting.** That ended the NexaAuth debate respectfully, with Mohit's own weights.
- **The choice between the two buy options rests on one strategic assumption:** whether NexaCorp wants a single identity platform for staff (already on Microsoft Entra ID) and customers. Today it doesn't need one, and AuthPilot is in place. That assumption goes into the ADR's context section, the AuthPilot renewal becomes the review point, and Entra External ID is named as the fallback in the exit plan.

#### The notifications matrix, and the weights argument

The notifications matrix was harder, and more instructive. Nitin, Gayatri, Jagdish, the head of compliance and you agreed the weights first. Compliance insisted on the top line: proof that a customer received their policy documents and renewal notices is a **regulatory obligation**, and a regulator can ask for it years later.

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

Option B scores 4 on evidence, not 3, only because of two conditions in its design: NotifyHub must send per-message delivery events by webhook, and NexaCorp stores them in its own evidence store.

Then the argument started. After seeing the scores, Saurabh and Commerce's tech lead proposed "control-first" weights: "Control and exit matter more than speed. We're an insurer, not a start-up."

You ran their weights in front of them instead of arguing:

| Scenario | Build | NotifyHub plus adapter | Compose | Winner |
|---|---|---|---|---|
| Agreed weights | 275 | 450 | 390 | NotifyHub |
| Commerce's weights: control 25, exit 20, time 5, TCO 10, channels 10 | 360 | 415 | 420 | Compose, narrowly |
| No delivery-event webhooks, no adapter: B's evidence and exit scores drop to 2 | 275 | 400 | 390 | NotifyHub, barely |
| That, plus 10× message volume makes NotifyHub's tier pricing worse: TCO score 3 | 275 | 360 | 390 | Compose |

Two lessons came out of this table.

1. **Even with Commerce's own weights, building came last.** The debate was never really "build vs buy". It was "how much control do we need over a bought service?"
2. **Option B is only robust with its conditions.** Without delivery events and the adapter, its lead nearly vanishes. So the delivery-event webhook and the export rights went into the contract as must-haves, and the adapter became a condition of the decision.

Then you asked Commerce the question that settled it: "What does *control* actually mean to you?" Their answer was specific. They wanted to own the consent model, the preference data and the event design, and they never wanted to be trapped again. Option B's design gives them all three. So Commerce's engineers now **own the `notify-adapter`, the consent store and the event design**, which is the genuinely NexaCorp-specific part. NotifyHub does the commodity delivery.

> **Aha!** Sensitivity analysis turns a fight about *conclusions* into a conversation about *values*. "Build vs buy" arguments are almost never really about technology. They are about how much each person cares about speed, control, cost and risk. Make those weights visible and the argument gets shorter and kinder.

> **Aha!** A sensitivity table also tells you **which contract clauses matter**. The scenario where NotifyHub's lead disappears is the list of things to negotiate before signing.

Gayatri got her speed: the in-house senders are being retired onto NotifyHub within a quarter, not a year.

> 🔗 **Deep dive:** For another full worked scorecard, with candidates, weights and a recommendation, see [Messaging · Ch 7 · The scorecard](#messaging-choosing/h-the-scorecard). For a scorecard plus a time-boxed bake-off for tooling decisions, see [Agentic SDLC · Ch 2 · The evaluation scorecard](#agentic-stack/h-the-evaluation-scorecard).

> **Mini-challenge:** Kamini asks, "Why not just pick the option with the lowest TCO and skip the matrix?" Give her a one-sentence answer and one NexaCorp example.

<details><summary>Answer</summary>

**One sentence:** TCO measures cost, but the decision also has to weigh risk, speed and control, and the matrix is how you trade those against cost openly instead of in someone's head.

**Example:** On TCO alone, NotifyHub wins notifications by about £165K over composing on Azure channels. But TCO says nothing about whether NexaCorp can prove delivery to a regulator. The matrix showed that without the delivery-event clause and the adapter, NotifyHub's lead shrinks to 10 points, and with 10× volume growth it loses. The matrix told Kamini which conditions make the cheap option safe, and those went into the contract.

</details>

### Trap 1: "we'll just build a small one"

Every home-grown platform at NexaCorp started as "a small one".

- LedgerOne, the old core system, began twelve years ago as "a small policy admin tool".
- The duplicated payment services from Chapter 2 each began as "a small wrapper".

The pattern is so predictable that you can draw it as a team's emotional journey:

```mermaid
journey
  title The small one, as Mohit's team would have lived it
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

The trap works because the **first 20% of the capability takes 20% of the effort and delivers 80% of the demo**. The remaining 80% of effort goes on the edge cases that make it safe and complete:

- account recovery;
- abuse and fraud;
- standards compliance;
- accessibility;
- localisation;
- audit evidence;
- upgrades.

None of that shows in the demo.

How to spot it in an RFC:

- The estimate covers building, not running. There is no year 2 line.
- The scope lists features, not the non-functional requirements: security, availability, audit and accessibility.
- The phrase "just" appears: "just JWTs", "just a queue", "just a template".
- No one has named the owner in year 3.
- The comparison is against the vendor's *price*, not the vendor's *capability*.

> **Try this Monday:** Take any open "let's build it" RFC and add three rows to it: **"Year 2 maintenance cost"**, **"Who is on call for this in year 3?"** and **"The ten things a mature product in this space does that we haven't listed."** If the authors can fill those in convincingly, the build case may be real.

### Trap 2: "buy, then customise to death"

The mirror-image trap is quieter, which makes it more dangerous. You buy a product to avoid building, and then you **build anyway**, inside the product. The customisations pile up until the product can't be upgraded and you are paying a licence *and* maintaining a fork.

Here is how it played out at a peer insurer that a NexaCorp board member used to advise. They bought a claims platform to avoid building one:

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

NexaCorp's own ClaimFlow is in **year 2 of that same timeline**. It has a dozen custom fields, a custom intake form that Chapter 2's heatmap marked "Simplify", and 14 open customisation requests, two of which ask for direct database writes from LedgerOne. You get to stop it here, which is far cheaper than stopping it in year 5.

How to avoid it:

- **Adopt the product's process before you change it.** Start with configuration, then use extension points (APIs, webhooks, the vendor's supported plug-in model), and only then consider customisation. Every customisation needs an ADR and an upgrade-test owner.
- **Keep differentiating logic outside the product.** NexaCorp's claims triage rules should live in NexaCorp's own service and call ClaimFlow through its API, not inside ClaimFlow's scripting engine.
- **Never write directly to a vendor's database.** It's the fastest way to make upgrades impossible and support contracts void.
- **Budget the upgrade every year.** If you can't upgrade within a quarter of a major release, treat it as an incident in slow motion.
- **Track a customisation index:** the number of customisations multiplied by the effort to retest each one per upgrade. Report it every quarter.

> **Watch out!** The two traps feed each other. A team burned by "customise to death" swears to build next time, and a team burned by "the small one" swears to buy. The method in this chapter breaks that pendulum, because it asks the same questions every time.

> 🔗 **Deep dive:** Getting *out* of a heavily customised legacy product without a big-bang rewrite needs the strangler fig and an anti-corruption layer. See [Design Patterns · Ch 6 · Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig). [Chapter 5](#ea-tech-strategy) puts ClaimFlow's simplification into the modernisation waves.

## Boundaries, trade-offs and anti-patterns

### When to use a formal build-vs-buy process

A formal process costs time, and it only pays off when the decision is big enough. These are the triggers NexaCorp uses:

| Trigger | Threshold | Why |
|---|---|---|
| Engineering effort | More than 2 engineers for more than one quarter | Below that, a team can decide in an ADR without a matrix |
| Contract value | More than £100K over the life of the contract, or more than 12 months' commitment | Procurement and finance need the TCO anyway |
| Data sensitivity | Any customer personal data, payment data or health data leaving NexaCorp's boundary | GDPR, PCI DSS and the CISO need due diligence |
| Blast radius | The capability is used by more than three teams, or is on the login or payment path | A wrong choice is expensive to unwind |
| Organisation stage | About 100+ engineers, or several teams solving the same problem | Duplication becomes likely, as the two payment services proved |

At NexaCorp's size (about 260 engineers in 22 teams), notifications and identity both hit every trigger.

### When NOT to use it

- **Small, reversible choices.** Choosing a date-formatting library, a test framework for one team or a SaaS tool with a monthly plan for five people doesn't need a matrix. Use the team's own ADR, or just decide.
- **Commodities with an obvious default.** If the [tech radar](#ea-tech-strategy) already names a default for the job, such as Azure Service Bus for queues, nobody needs to re-run the analysis.
- **Genuine genesis work.** Exploring an AI claims-triage idea in a two-week spike is learning, not sourcing. Matrices need options, and genesis has none yet.
- **Startups and small companies.** Below roughly 30 engineers, the founder's or CTO's judgement plus a one-page note is faster and good enough. The heavy process belongs at scale.

> **Ivory tower alert:** If every SaaS purchase over £500 needs an architecture-board matrix, teams will route around you, just as they did with the old 9-week review queue in [Chapter 1](#ea-what-is). The build-vs-buy method must be **self-service**: teams run it themselves with the template, and the architecture function only reviews decisions above the thresholds.

### Hard boundaries and failure modes

| Failure mode | What it looks like | The fix |
|---|---|---|
| **Weights after scores** | The favoured option always wins; weights change after the first draft | Lock weights in writing before scoring; record who agreed them |
| **Spreadsheet theatre** | Scores to one decimal place, 25 criteria, nobody trusts it | Use at most 7–8 criteria, whole-number scores and written anchors for each score |
| **TCO without people** | The "build" option shows only cloud costs | Fully loaded people cost is mandatory, and so is year 2+ maintenance |
| **TCO without exit** | Buy looks cheap because leaving is free on paper | Every buy option carries an exit provision |
| **Vendor capture** | The evaluation criteria are copied from one vendor's feature list | Write criteria from NexaCorp's needs *before* any demo |
| **Analysis paralysis** | A third bake-off, a fourth vendor and six months without a decision | Time-box: two to six weeks depending on size, then decide with what you know |
| **Abstraction mania** | Every vendor wrapped in a home-grown interface | Abstract only proprietary, widely used, likely-to-change interfaces |
| **Core inflation** | Every team insists its area is core | The test is a customer's reason to choose NexaCorp, checked with Product and Sales |
| **Sunk-cost loyalty** | "We've already spent £300K building it" | Decide on future costs and benefits only; past spend is gone either way |

### How to choose: the rule

> **Build what makes customers choose you; buy what is a product; rent what is a utility; compose when you own rules no product captures. Agree the weights before the scores, count five years including people and exit, and write the exit plan before you sign.**

## Templates and artefacts

Copy these into your own repository. Each one is filled in with NexaCorp's month-3 decisions, so you can see the level of detail that makes a template useful. The blank versions live in [the template library](#ea-templates).

### Template 1: weighted build-vs-buy scorecard, notifications

```markdown
# Sourcing scorecard: customer notifications

- Decision ID: SRC-003   (recorded as ADR-0032)
- Owner: Commerce (Nitin Ahluwalia); notify-adapter owned by Commerce engineers
- Facilitator: Principal architect
- Weights agreed: month 3, week 2, BEFORE scoring, by Nitin Ahluwalia,
  Gayatri Khanna, Jagdish Naidu, head of compliance, principal architect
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
- Owner: Mohit Chawla's team (integration, migration, identity runbook)
- Security sign-off: Jagdish Naidu, CISO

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
   Mohit's freed engineers move to embedded-insurance checkout.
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

Owner: Principal architect   Security: Jagdish Naidu   Finance: Kamini Sarin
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
- Plan owner: Mohit Chawla's team   Reviewed: yearly, and 6 months before renewal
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

The template library also holds a filled exit plan for NotifyHub, built around the `notify-adapter`.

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

> **Try this Monday:** Pick the most expensive SaaS contract your team depends on and write its exit plan in 45 minutes, using Template 5. If you can't fill in the "What we must take with us" table, you've found your biggest unpriced risk.

## The Microsoft and Azure ecosystem

The method works anywhere. In an Azure-centred organisation like NexaCorp, this is where it meets real tooling.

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

| Concept in this chapter | Microsoft and Azure tooling | How NexaCorp uses it |
|---|---|---|
| **Buy through a consolidated channel** | **Azure Marketplace**, including **private offers** negotiated with a publisher | Where a vendor sells through the Marketplace, buy there. Charges appear on the Azure invoice and in Cost Management, rather than on a separate credit card. |
| **Commitment-aware purchasing** | **Microsoft Azure Consumption Commitment (MACC)** | Some Marketplace purchases can count towards a MACC commitment if the offer is eligible. Eligibility and terms vary by offer and agreement, so **check the current docs and your own agreement with Finance** before you count on it. |
| **Buy, not build, for identity** | **Microsoft Entra ID** for workforce identity and managed identities for services; **Microsoft Entra External ID** for customer and partner identity (CIAM) | Staff sign in with Entra ID, and services authenticate with managed identities. Customer login stays on AuthPilot for now. Entra External ID scored second and is the named fallback in the exit plan, to be revisited at AuthPilot's renewal. Microsoft has positioned External ID as the path for new customer-identity projects instead of Azure AD B2C, so **check the current docs** for product status. |
| **Rent commodity channels** | **Azure Communication Services** (email, SMS, voice, chat, and messaging channels such as WhatsApp, depending on region and feature) | The small Azure adapter behind `notify-adapter`: NexaCorp's tested exit path from NotifyHub, drilled yearly. Channel availability and regulatory requirements (for example, sender registration) vary by country, so check the current docs. |
| **Rent push delivery** | **Azure Notification Hubs** | Push notifications to iOS and Android through Apple and Google push services. Part of the compose option, and of the exit path if NexaCorp ever leaves NotifyHub. |
| **Event triggers for messages** | **Azure Event Grid** or **Azure Service Bus** | Domain events (payment failed, policy renewed) trigger the notification API. See [Messaging · Ch 7](#messaging-choosing) for broker choice. |
| **TCO tracking** | **Cost Management**: tags, cost allocation rules, budgets, exports (FOCUS-format exports are supported) | Every resource for a sourcing decision carries `capability` and `decision` tags. Budgets alert at 80% of the TCO-sheet run line. People costs come from Finance and are joined in a workbook, because Cost Management sees cloud spend, not salaries. |
| **Early-stage estimates** | **Azure pricing calculator** and the **Azure TCO calculator** | Rough run-cost lines for the build and compose options. Treat calculator outputs as estimates and label them. |
| **Guardrails on what gets bought** | **Azure Policy** (allowed resource types, allowed locations) | It stops shadow deployments of unapproved services in NexaCorp subscriptions. It does *not* stop credit-card SaaS, so pair it with a finance control on expense claims. |
| **Vendor security posture** | **Microsoft Defender for Cloud**, and Defender for Cloud Apps for SaaS discovery (check current licensing) | Discover shadow SaaS in use, such as that credit-card email provider, and assess the Azure-hosted parts. |
| **Application and vendor portfolio** | EA repository tools such as **SAP LeanIX** or **Ardoq** | Record each application, its vendor, contract dates, sourcing decision and exit plan. Features differ by product and edition, so check the vendor docs. |
| **Decisions as code** | **GitHub** (ADRs, issues, Discussions, Projects) or **Azure Boards** | Scorecards live next to the ADR that records the decision. The renewal date is an issue with a due date 120 days before the notice period. |

> 🔗 **Deep dive:** Why identity sits at the centre of NexaCorp's security model, and how services authenticate to each other once customers are signed in, is covered in [Services · Ch 10 · Identity is the new perimeter](#services-security/h-identity-is-the-new-perimeter) and [Services · Ch 10 · Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service). Tracking the run costs of these decisions month by month is the subject of [Chapter 6 · FinOps and cloud economics on Azure](#ea-finops).

> **Watch out!** Buying through the Marketplace doesn't remove the need for due diligence. A Marketplace listing tells you how you'll be billed. It does not tell you how the vendor handles your data. Jagdish's checklist applies whatever the purchasing channel.

> **Try this Monday:** In Cost Management, filter last month's costs by publisher type, to separate Marketplace from Azure services. Then ask Finance for SaaS charges on expense claims and corporate cards. The difference between the two lists is your shadow-SaaS map.

## War stories

> **War story: the auth server that outlived its authors.** A payments company built its own OAuth server in year 2, "because the vendors didn't support our flows". It worked well. By year 5, all three original authors had left. A new standard flow was needed for a bank partnership, and nobody understood the token-signing code well enough to change it safely. The company spent nine months and a large consultancy bill migrating to a product, which supported the needed flow out of the box. The lesson NexaCorp took was that **the true cost of a build arrives when its authors leave**, so model that year, not year 1.

> **War story: the notification vendor and the regulator.** An insurer moved all customer messages to a popular multi-channel SaaS. It went live in three weeks and everyone celebrated. Two years later, a regulator asked the insurer to prove that a group of customers had received specific renewal notices. The vendor's delivery logs were kept for 90 days. The insurer could prove that it had *asked* for messages to be sent, but not that they had been delivered. The remediation programme cost more than the platform. This is why NexaCorp gives evidence a weight of 20, and why the delivery-event webhook is a must-have in the NotifyHub contract.

> **War story: the open-source fork nobody owned.** A team adopted an open-source workflow engine, then patched it "just once" to add a tenancy feature. Three upstream releases later, the patch conflicted with a security fix. The team stayed on the old version for 14 months, until a penetration test flagged the known vulnerability. The fix took two engineers a quarter. NexaCorp's rule about private forks, "contribute upstream, use extension points, or don't adopt", comes from stories like this one.

## Interview corner

These questions are expanded, with model answers, in [Interview bank · Tier 2, FinOps, build vs buy, strategy and modernisation](#ea-interview-tier2).

**Q1. How do you decide whether to build or buy a capability?**

Start with two questions. Is this core, meaning a reason customers choose us? And how evolved is it: genesis, custom, product or commodity? Build core capabilities that are not yet products. Buy products. Rent commodities. Compose when you own rules no product captures. Then confirm with a five-year TCO that includes people, opportunity cost and exit, and a weighted matrix whose weights were agreed before scoring. Finish with a sensitivity analysis so stakeholders can see what would flip the decision.

**Q2. A senior engineer says, "We could build auth in two weeks." How do you respond?**

Respect the skill and redirect the question. The first two weeks deliver the demo, but the cost lives in years 2 to 5: account recovery, MFA, bot attacks, passkeys, audit evidence, key rotation and the on-call rota. Ask them to add year 2 maintenance, a named year-3 owner and the ten features a mature product has that the plan lacks. Then show the TCO. In NexaCorp's case the gap was about £1.2M over five years, before opportunity cost. Identity is a product's core and our context.

**Q3. How do you manage vendor lock-in?**

Treat it as a priced choice, not something to avoid at all costs. Assess the five ingredients: data, interfaces, skills, contract and process. Prefer open standards at the seams, such as OIDC for identity. Negotiate export rights, termination assistance and renewal caps. Abstract only proprietary, widely used interfaces with a realistic reason to switch. Write an exit plan with triggers, test the data export every year, and keep an exit provision in the TCO.

**Q4. What are the risks of adopting open source in a regulated enterprise?**

There are four: community health (bus factor, release cadence, security response), licence (copyleft obligations and source-available relicensing), support (who you call at 3 a.m.) and forking (private patches that block upgrades). Mitigate with automated health signals such as the OpenSSF Scorecard, a licence policy, commercial support or managed open source for critical components, and a rule against private forks without an ADR and an owner.

**Q5. Two VPs disagree about a vendor decision. How do you resolve it with a decision matrix?**

Lock the weights before scoring, with both VPs in the room. If they disagree on weights, run both sets and show the result. Often the disagreement turns out to rest on one criterion, as NexaCorp's notification decision rested on the audit trail. Take that criterion to whoever owns that risk (compliance, security or Finance) and let them set it. The matrix turns a fight about conclusions into a conversation about values.

## Key takeaways

- **Core vs context** decides *whether* to build: build only what makes customers choose you. Critical is not the same as core.
- **Evolution** decides *how* to source: build genesis and custom capabilities, buy products, rent commodities, and compose when you own rules a product can't capture.
- **TCO is five years, not one invoice.** Include fully loaded people, maintenance, security, on-call, compliance evidence, integration, customisation, opportunity cost and exit.
- **Open source is free as in puppy.** Check community health, licence, support and fork risk, and prefer managed open source for critical context.
- **Lock-in is a price.** Use standards at the seams, contract clauses, tested exports and abstractions only where they pay.
- **Weights before scores, then sensitivity.** Show which assumption would flip the decision and let the owner of that risk set it.
- **Watch both traps.** "We'll just build a small one" and "buy, then customise to death" are mirror images, and both are cured by the same questions.
- **Make it self-service.** Thresholds and templates let teams decide most cases themselves. The architecture function reviews only the big, irreversible ones.

## Sources

- Geoffrey A. Moore, *Dealing with Darwin: How Great Companies Innovate at Every Phase of Their Evolution* (2005): core vs context, and mission-critical vs supporting.
- Simon Wardley, *Wardley Maps* (published openly online and on Medium), and learnwardleymapping.com: evolution stages Genesis, Custom-built, Product (+rental) and Commodity (+utility).
- Thoughtworks Technology Radar (thoughtworks.com/radar): published twice a year, with Adopt, Trial, Assess and Hold rings.
- Matthew Skelton and Manuel Pais, *Team Topologies* (2019): platform teams and X-as-a-Service interactions for bought and composed capabilities.
- Tanya Reilly, *The Staff Engineer's Path* (2022), and Will Larson, *Staff Engineer: Leadership Beyond the Management Track* (2021): writing decisions and influencing without authority.
- Open Source Initiative (opensource.org), the Open Source Definition and approved licences; SPDX licence list (spdx.org/licenses).
- OpenSSF Scorecard (github.com/ossf/scorecard) and CHAOSS community health metrics (chaoss.community).
- FinOps Foundation (finops.org): the FinOps Framework and the FOCUS specification.
- Microsoft Learn: Microsoft Entra External ID overview; Microsoft Entra ID; Azure Communication Services overview; Azure Notification Hubs overview; Azure Marketplace private offers and Azure consumption commitment benefit; Cost Management (tags, cost allocation, exports); Azure pricing and TCO calculators.
- Microsoft Learn: Cloud Adoption Framework (Strategy and Plan methodologies) and Azure Well-Architected Framework (Cost Optimization pillar).
- Michael Nygard, "Documenting Architecture Decisions" (2011), and adr.github.io: ADR format used to record each sourcing decision.
