---
title: Chapter 5 · Technology strategy, tech radar and roadmaps
track: Enterprise Architecture
date: 2026-12-02
summary: Thirty databases, five front-end frameworks and a roadmap nobody believes; learn to write a technology strategy as a set of choices, run a tech radar that teams trust, build golden paths instead of cages, rationalise the portfolio with TIME, plan modernisation waves with the 7 Rs, and turn a three-year vision into quarterly roadmaps that respect capacity.
---

It is five past two, lunch was heavy, and half the room is looking at phones. Then a slide with thirty logos appears. Somebody laughs, and stops. After this page, you can turn a slide like that into a strategy: one page with a few choices, and with a list of what you will stop. You can also plan the next quarters so that people believe you.

## Learning objectives

After reading this page, you'll be able to:

- Tell a strategy apart from a list of technologies.
- Use a tech radar and golden paths to guide teams.
- Sort applications and plan how to modernise them.
- Build a roadmap that people can trust.
- Avoid common strategy failures.

## In short

A technology strategy is **not** a list of technologies, a vision statement or a feature roadmap. It is a small set of **choices**: where NexaCorp will put its limited engineering effort, and therefore what it will *stop* doing.

> **Related tracks:** [Azure Services Field Guide: Which Azure service should I pick? The master lookup](#azs-chooser).

- **Rumelt's kernel (core).** Every real strategy has three parts:
  - a **diagnosis** of the problem;
  - a **guiding policy** for dealing with it;
  - a set of **coherent actions** (actions that support each other) that carry out the policy.
- **A paved road, not a cage.** Make the standard path the easiest path. Allow sensible exceptions with an ADR. Close only the few roads that are really dangerous.
- **The tech radar** (Adopt, Trial, Assess, Hold) is the visible record of those choices, with versions. People trust it only if there is a clear process to manage it, and money to retire what is on Hold.
- **Golden paths.** Ritu's platform team turns the radar into ready-made templates that teams use themselves. Then following the standard is faster than ignoring it.
- **TIME** (Tolerate, Invest, Migrate, Eliminate) sorts the list of applications. The **7 Rs** (retire, retain, rehost, replatform, refactor, rearchitect, replace) say *how* each application moves, and **waves** say *when*.
- **Roadmaps that people believe** describe **results, not features**. They use **now, next and later** instead of false dates. They are checked against **dependencies and capacity** before anyone promises them.

By the end of this chapter, NexaCorp has:

- a one-page strategy;
- radar v1, with four default data stores (one of them only a cache) and one default front-end framework;
- a TIME review of its main applications;
- a 30-month plan of modernisation waves;
- a quarterly roadmap signed by the CFO, the CTO and the VPs.

## Words you need

| Word | Simple meaning |
|---|---|
| Strategy | A set of choices about where to put effort |
| Diagnosis | What the real problem is |
| Guiding policy | The general approach, which rules some things out |
| Sprawl | Too many different tools that grew without a plan |
| Paved road | The supported, easy, default way |
| Golden path | A ready-made template for one common job |
| Tech radar | A public list: use, try, explore or stop |
| Blip | One technology shown on the radar |
| Portfolio | All the applications the company runs |
| Modernisation | Updating old systems |
| Wave | One stage of a migration plan |
| Roadmap | A plan of what comes now, next and later |
| Capacity | How much work the teams can really do |
| Colocation | Renting space for your own servers in a shared data centre |

## The organisational crisis

One afternoon, two slides, and then three questions from a CEO who has said nothing for forty minutes.

### Month 4: the slide with thirty logos

The offsite (meeting away from the office) is in a hotel room with a patterned carpet and a jug of warm coffee at the back. It is 14:05 on day two, the time after lunch when people look at their phones.

Then Sanjay, the CISO, shows one slide, and nobody looks at a phone. It is a grid of thirty logos, six across and five down, one for each production database at NexaCorp. There are eight different database engines among them. Some logos are repeated so often that they look like wallpaper.

Somebody at the back laughs, then stops when they see it is not a joke.

"Every one of these needs patching, backup testing, proof of encryption at rest (stored data) and access reviews for SOC 2," he says. "We have two database specialists. For three of these engines, nobody in the company has ever upgraded one. One is a MongoDB Atlas cluster that somebody in Marketing Analytics bought with a credit card. It contains customer email addresses."

Nisha, Head of Data, adds the data view. Eleven jobs that run at night copy customer data between seven of those databases. Nobody can say which copy is the true one.

Here is the estate (all the systems), by engine:

```mermaid
pie
  title NexaCorp production databases by engine, month 4, 30 in total
  "Azure SQL Database" : 10
  "Azure Database for PostgreSQL" : 6
  "Azure Cosmos DB" : 5
  "MongoDB Atlas" : 3
  "SQL Server on VMs" : 2
  "MySQL" : 2
  "Cassandra on VMs" : 1
  "Neo4j" : 1
```

Then Sandeep, VP Engineering for Commerce, describes the front end. NexaCorp has **13 web apps for customers and brokers**, built with **five frameworks**:

- 6 React apps;
- 2 Angular apps;
- 2 AngularJS apps, including the broker portal, on a framework whose official support ended at the end of 2021;
- 2 Vue apps;
- 1 Svelte app.

The design system (shared look and components) exists in three versions that do not work together. Hiring is like a lottery. "We advertised for a Vue engineer last quarter," Sandeep says, "hired one, and they left after five months because they were the only one."

### The roadmap nobody believes

Then Divya, VP Product, shows the technology roadmap from twelve months ago. It promised 41 items over four quarters, and nine were delivered. Nobody in the room can say whether the other 32 were cancelled, delayed or still in progress.

"Here's the problem," Divya says. "Every quarter, engineering promises a list of features. Then the payments incident happens, or the audit happens, and the list quietly dies. So product teams stopped believing the roadmap. They go directly to the engineers they like."

Rajesh, the CEO, has listened for forty minutes. He speaks once:

> "I don't need to understand databases. I need to know three things. What are we going to stop doing? What will customers notice? And when you say 'next quarter', can I believe you?"

### Why this lands on your desk

After the meeting, Vikram, the CTO, writes you a note:

> "I need a technology strategy by the end of the month. One page that Rajesh will read. And please, not a list of every technology we like. Ritu's team will build whatever you choose, so choose things they can actually pave."

(To "pave" means to make it a ready, supported default.)

You know what a bad strategy looks like, because NexaCorp's last one is in the wiki. It is called "Technology Vision 2025" and has 31 pages. It contains:

- phrases like "cloud-native excellence" and "best-of-breed innovation";
- a list of 60 approved technologies, including all eight database engines;
- a roadmap of 41 features.

It made no choices, so it changed nothing.

> **Aha!** NexaCorp did not get to 30 databases because of bad engineers. It got there because **nobody ever said no**, and saying yes was always free for the team that asked. Every engine was a sensible local decision. Together they became a cost that is too high for the whole company. A strategy's job is to put a price on that company-wide cost.

## The framework in plain English

What do we stop, what will customers notice, and can I believe you? Keep Rajesh's three questions next to you. Each tool below has to help with one of them.

### Strategy is a set of choices: Rumelt's kernel

**In plain English:** a strategy says what the real problem is, picks one way to deal with it, and lists a few actions that support each other. It is about what you will stop doing as much as what you will do.

**The everyday analogy:** a good family doctor does not give you a leaflet with every healthy habit. She says: "Your knee hurts because your leg muscles are weak" (diagnosis). "We will make them stronger before any operation" (guiding policy). "Do these three exercises every day, and no running for six weeks" (coherent actions).

But a patient has one body and one doctor. NexaCorp has 22 teams, and each must accept the advice as its own.

Richard Rumelt's *Good Strategy/Bad Strategy* (2011) gives the most practical definition of strategy you will find. A good strategy has a **kernel** of three parts.

1. **Diagnosis.** What is really happening? What is the crux, the main thing in the way? A good diagnosis makes a confusing situation simple enough to act on.
2. **Guiding policy.** The general approach for dealing with that obstacle. It is a signpost, not a to-do list. It rules things out.
3. **Coherent actions.** Planned steps that carry out the policy. "Coherent" means they make each other stronger, and are not just a list of wishes.

Rumelt also names the signs of **bad strategy**. NexaCorp's old "Technology Vision 2025" showed all four:

| Sign of bad strategy | What it looked like at NexaCorp |
|---|---|
| **Fluff**: big words that hide a lack of thinking | "Cloud-native excellence through best-of-breed innovation" |
| **Failure to face the challenge** | Never mentioned the sprawl, the duplicate payment services or the colocation contract ending in year 2 |
| **Mistaking goals for strategy** | "Be the most innovative insurtech in Europe" is a goal. It does not say how. |
| **Bad strategic objectives**: a long list of unconnected items | 41 roadmap features and 60 approved technologies |

Here is NexaCorp's new kernel. It became the centre of the one-page strategy you will see in the templates:

```mermaid
flowchart TD
  subgraph diag["Diagnosis"]
    D1["Sprawl taxes every decision<br/>8 DB engines, 5 UI frameworks, 3 logins"]
    D2["Engineering time goes to running variety<br/>not to the core from Chapter 4"]
    D3["Colocation contract ends in year 2<br/>LedgerOne still runs there"]
  end
  subgraph pol["Guiding policy"]
    P1["Concentrate engineering on the core<br/>by making the paved road the easy road<br/>and paying down variety in funded waves"]
  end
  subgraph act["Coherent actions"]
    A1["Radar v1 with few defaults"]
    A2["Golden paths from platform team"]
    A3["20 percent capacity for modernisation"]
    A4["TIME review, eliminate first"]
    A5["Outcome roadmaps checked for capacity"]
  end
  D1 --> P1
  D2 --> P1
  D3 --> P1
  P1 --> A1
  P1 --> A2
  P1 --> A3
  P1 --> A4
  P1 --> A5
```

See how the actions support each other:

- The **radar** decides the defaults.
- The **golden paths** make those defaults the easiest choice.
- The **reserved capacity** (engineering time set aside) pays to move the old systems onto them.
- **TIME** decides what moves first.
- The **outcome roadmap** shows executives what customers will notice.

"Can we leave out the reserved capacity, just this year?" Divya asks.

"Then the radar says Hold, and nobody has time to move anything," you say.

"But the golden paths still work."

"Yes, for new services. The old ones stay where they are, and we pay for both."

That is what coherence means: take away any one action, and the others get weaker.

> **Aha!** The guiding policy says what NexaCorp will **not** do: it will not keep paying for variety just for variety. For example, nobody starts a second Svelte app, even if two engineers love it. A strategy that makes nobody a little unhappy has not made a choice.

#### Worked example: testing a proposed action for coherence

In week 3, a proposal with good intentions arrives. It says: "Add a sixth action: run an innovation fund where any team can trial any new technology." Test it against the kernel.

| Question | Answer |
|---|---|
| Does it deal with the diagnosis? | No. The diagnosis is too much variety; this adds more |
| Does it follow the guiding policy? | No. The policy is to focus effort; this spreads it out |
| Does it support the other actions? | It weakens two: the radar's defaults and the capacity set aside to reduce variety |

So it does not go in. That does not mean innovation stops. The radar's Assess and Trial rings are the place for it, with an owner and a review date. A good strategy says no to good ideas that point the wrong way.

> **Boundary check:** a kernel is only as good as its diagnosis. If you pick the wrong main problem, every action will solve the wrong problem very efficiently. And a strategy is not for ever. When the diagnosis changes (a company is bought, a new law arrives), rewrite it. Do not just add actions on top.

**Edge cases and exceptions:**

- **Two main problems at once.** NexaCorp had sprawl and a colocation deadline. Do not write two strategies. Show how one policy deals with both, as the kernel above does with "funded waves".
- **A diagnosis nobody wants to hear.** "Engineering time goes to running variety" suggests that past decisions were costly. Say it as a problem with the system, not a judgement of the people who made those choices.
- **Strategy that comes from above.** The company strategy may be unclear. Then write your technology kernel against the clearest business goal you can find. Say so in the document.

> **Mini-challenge:** Which of these is a guiding policy, and which are goals or fluff? (a) "Be a world-class engineering organisation"; (b) "Reduce database engines by 50%"; (c) "Concentrate engineering on the core by making a small paved road the easiest road".

<details><summary>Answer</summary>

(a) is fluff: it rules nothing out. (b) is a goal, or a measure of success; it says what, not how. (c) is a guiding policy: it names an approach and rules things out, such as paying for variety just for variety.

</details>

### Standards vs freedom: a paved road, not a cage

Divya's first reaction to "a radar with few defaults" was worry. "So now architecture tells my teams which tools they can use? That's the bottleneck I've been complaining about."

**In plain English:** a paved road is a ready-made, supported, default way of building things. You can still go your own way for a good reason, but then you pay the cost yourself.

The answer is the **paved road** idea. Netflix's engineering culture made it popular, and it is now standard in platform engineering.

**The everyday analogy:** think of a city:

- **Paved roads** have lights and signs, are looked after and are fast. Most people use them because they are the best way to get anywhere, not because they are forced to.
- **Off-road driving** is allowed. You can drive your own 4×4 across the field if you have a good reason. But you look after your own car, and nobody pulls you out.
- **Closed roads** are few and clearly marked, for example an unsafe bridge. They are closed for safety, not because of taste.

| Lane | Meaning | NexaCorp examples | Who supports it |
|---|---|---|---|
| **Paved road** | The default. Supported by the platform team, fast to start, follows the rules by design | Azure SQL Database, PostgreSQL flexible server, React with TypeScript, Container Apps, the service golden path | Platform team, on-call shared |
| **Off-road with an ADR** | Allowed for a real reason, recorded in an ADR, supported by the team that chose it | Neo4j for the fraud graph, a special time-series store for telematics (data from devices) | The choosing team, including on-call and patching |
| **Closed road** | Not allowed for *new* work | New AngularJS, new MongoDB Atlas outside a landing zone, any new data store holding personal data without Security review | Nobody: what exists gets a plan to retire it |

A city's roads were built long ago, though. In engineering, a paved road must be built **before** anyone is asked to use it, and looked after as products and versions change. A paved road that nobody looks after is worse than a dirt track, because people trust it.

The rule that makes this fair: **teams pay for their own variety.** Suppose you go off-road. Then you own the patching, the on-call, the security evidence and the hiring for that technology. For example, the one person who knows your special database goes on holiday for two weeks. Who gets the call at night? Most teams see that price and choose the paved road themselves. That is exactly the point.

Here are the principles behind NexaCorp's paved road. The template library writes them in TOGAF style (name, statement, rationale, implications). They are summarised here:

```mermaid
mindmap
  root((NexaCorp technology principles))
    Defaults over mandates
      Make the right way the easy way
      Exceptions are allowed with an ADR
    You build it, you run its variety
      Off-road teams own patching and on-call
      Cost of variety is visible
    Retire before you add
      A new engine needs an exit for an old one
      Hold items get sunset dates
    Platform as a product
      Golden paths have users and roadmaps
      Adoption is earned not enforced
    Outcomes over features
      Roadmaps promise customer-visible change
      Dates only for committed work
```

#### Worked example: the fraud team goes off-road

In month 5, the fraud team wants a graph database (stores things and their links) for a new feature that finds fraud rings. Azure SQL and Cosmos DB are both on the paved road. They can do it, but awkwardly, because these questions follow many links.

Here is what going off-road costs the team, as written in their ADR:

| Cost of variety | Paved road | Off-road (Neo4j, already used for the fraud graph) |
|---|---|---|
| Provisioning | Golden path, minutes | Team builds and looks after its own infrastructure code |
| Patching and upgrades | Platform team | Fraud team |
| On-call | Shared platform rota | Fraud team's own rota |
| SOC 2 evidence | Created by the platform | Fraud team creates it for each audit |
| Hiring | Large pool | Small pool; the team's own hiring problem |

They accept the cost, because the feature is core to finding fraud and the engine is already used under an ADR. A month later, a different team asks for a graph database for a small "related products" box on a page.

They see the same table and use SQL instead. Same rule, two different and sensible answers.

> **Boundary check:** "teams pay for their own variety" works only if the costs are real and people can see them. If the platform team quietly patches the off-road database anyway, the price is not real and variety comes back. The paved road also cannot cover every need. Forcing a graph problem into SQL can cost more than the variety you saved.

**Edge cases and exceptions:**

- **Variety the team cannot afford to run.** A two-person team that goes off-road with a database nobody else knows depends on one key person. The ADR should name a second person who can run it.
- **Off-road that becomes popular.** If three teams separately go off-road to the same thing, that is a signal for the radar, not a rule-breaking problem. Move it to Trial and think about paving it.
- **Close roads for safety, not taste.** Close a road only for security, legal or support reasons, such as a framework that is no longer supported. Closing a road because architecture likes something else better turns the paved road into a cage.

> **Mini-challenge:** A team asks to build a new internal app in Svelte, because two of its engineers love it. Svelte is on Hold. What is the answer, and is it a closed road or an off-road one?

<details><summary>Answer</summary>

No for new work. Hold means "no new usage", so in practice it is closed for new apps. The reason is not taste.

NexaCorp is trying to go from five front-end frameworks to two. Every new Svelte app adds hiring, design-system and security cost to the variety that is being reduced. If the team believes the evidence has changed, they can propose moving Svelte back to Assess with a pull request. That is the radar's open door.

</details>

> **Ivory tower alert:** The fastest way to destroy a paved road is to order people to use it before it is built. If the "standard" path takes three weeks of tickets and the off-road path takes an afternoon, teams will go off-road and be angry with you. **Pave first, then recommend, and close roads only where there is a real safety reason.**

> 🔗 **Deep dive:** See how a company builds a paved road for AI coding agents, with templates, a private marketplace and self-service onboarding. It is in [Agentic SDLC · Ch 9 · The paved road](#agentic-enterprise/h-the-paved-road). For the same idea with a platform team serving 40 engineers, see [Services · Interview · Principal · Q50 Platform team and golden paths](#services-interview-principal/h-q50-how-would-you-set-up-a-platform-team-and-golden-paths-for-40-engineers).

### The tech radar: choices you can see

**In plain English:** a tech radar is a public list with versions. For each important technology it says: use it freely, try it carefully, explore it, or stop starting new things with it.

**The everyday analogy:** a hospital has a list of medicines that doctors may give. Most are standard. Some are allowed in trials, with supervision. A few are being reviewed. Some are being withdrawn: nobody new gets them, and patients who take them are moved to something else over time. Behind the medicine list stand scientific evidence and regulators. Behind a radar stands only your own experience, so it needs a clear process to stay honest.

Thoughtworks has published its **Technology Radar** twice a year for more than ten years. It made a simple format popular that many companies now use inside, including Zalando, which shared its own radar tool as open source. Thoughtworks also offers a "Build Your Own Radar" tool.

**The four rings** say how much NexaCorp trusts a technology:

| Ring | Meaning at NexaCorp | What a team may do |
|---|---|---|
| **Adopt** | Proven here, supported on the paved road, the default for its job | Use it freely; the platform team supports it |
| **Trial** | Promising, used in production by one or two teams with an owner | Use it on a real project with the owning team's agreement and an ADR |
| **Assess** | Worth exploring; not yet used in production | Spikes, small proofs and reading; no production data |
| **Hold** | Do not start anything new with it. What exists gets a plan | No new usage; existing usage is listed with an end date (sunset) |

**The four quadrants** (four areas of the circle) group the blips. NexaCorp changed the Thoughtworks quadrants to suit its needs:

- **Languages and frameworks:** C#, TypeScript, React, Python.
- **Data stores:** the 30-database problem lives here.
- **Platforms and infrastructure:** compute, identity, messaging and bought platforms from [Chapter 4](#ea-build-buy).
- **Techniques and tools:** ADRs, infrastructure as code, OpenTelemetry, feature flags.

Here is NexaCorp's radar v1. It plots how proven each technology is *at NexaCorp* against how well it fits the strategy. The full table, with all 38 blips, is in the templates section.

```mermaid
quadrantChart
  title NexaCorp tech radar v1 as fit vs evidence
  x-axis Little evidence at NexaCorp --> Proven at NexaCorp
  y-axis Poor strategic fit --> Strong strategic fit
  quadrant-1 Adopt
  quadrant-2 Trial or Assess
  quadrant-3 Not on the radar
  quadrant-4 Hold and plan exit
  Azure SQL Database: [0.9, 0.88]
  PostgreSQL flexible server: [0.78, 0.82]
  React with TypeScript: [0.86, 0.9]
  Container Apps: [0.66, 0.8]
  NextJS: [0.35, 0.75]
  Deployment Environments: [0.15, 0.7]
  Developer portal: [0.1, 0.62]
  AngularJS: [0.8, 0.08]
  MongoDB Atlas: [0.55, 0.15]
  Cassandra on VMs: [0.6, 0.2]
  Vue: [0.56, 0.25]
  Svelte: [0.53, 0.18]
```

> **Watch out!** The quadrant chart is for teaching. NexaCorp's *published* radar uses the standard rings and quadrants, so people can compare it with the Thoughtworks radar and other companies' radars. Do not invent a new picture style for something people need to read in ten seconds.

#### The governance process: who moves a blip?

People trust a radar only if they know how a blip gets on it, moves between rings and leaves it. NexaCorp's process is light on purpose:

- **Anyone** can propose a blip, with a short pull request to the radar repository.
- A **Technology Advisory Group (TAG)** meets every two weeks for 45 minutes. It has senior engineers from six teams, who change over time, plus Ritu (platform), Sanjay's delegate (security), Nisha's delegate (data) and you.
- The radar is **published every quarter**, with a short "what changed and why" note.
- **Moving something to Adopt needs the platform team's agreement**, because Adopt means "paved and supported". The radar cannot promise what the platform does not provide.
- **Moving something to Hold needs a retirement plan** for what already uses it, with an end date and an owner who has money for it.

```mermaid
flowchart LR
  A["Engineer opens<br/>radar pull request"] --> B["Async review<br/>one week"]
  B --> C{"TAG fortnightly<br/>45 minutes"}
  C -->|"Assess or Trial"| D["Merged with owner<br/>and review date"]
  C -->|"Adopt"| E{"Platform team<br/>can pave it?"}
  C -->|"Hold"| F["Retirement plan<br/>with sunset date"]
  C -->|"Not yet"| G["Feedback to author<br/>reopen any time"]
  E -->|"Yes"| H["Golden path backlog<br/>then Adopt"]
  E -->|"No"| D
  F --> I["Quarterly radar<br/>release note"]
  D --> I
  H --> I
```

And here is the life of one blip:

```mermaid
stateDiagram-v2
  [*] --> Assess : proposed by an engineer
  Assess --> Trial : spike succeeded, owner named
  Assess --> Dropped : spike failed or no need
  Trial --> Adopt : two teams in production, platform paves it
  Trial --> Hold : production pain outweighs value
  Adopt --> Hold : better option adopted or vendor risk
  Hold --> Retired : last usage removed
  Dropped --> [*]
  Retired --> [*]
```

#### Worked example: one blip's journey

Next.js went onto the radar in month 4 at Trial, owned by the SMB customer app team. Here is how it might move, illustratively:

| When | Event | Ring |
|---|---|---|
| Month 4 | SMB app team opens a pull request with the problem, evidence and exit plan | Trial |
| Month 6 | In production for the SMB app; a second team uses it for the broker portal's first React journey | Trial |
| Month 8 | Two teams in production; TAG asks Ritu whether the golden path can include it | Trial, pending paving |
| Month 10 | Front-end golden path template ships with Next.js | Adopt |

Notice what was needed to reach Adopt. It was not excitement. It was two teams in production **and** a golden path. Without the golden path, it would have stayed at Trial, however popular it was.

#### How to actually retire Hold items

"MySQL is on Hold," an engineer in the advisory group says. "So that's done."

"What is done?" Ritu asks. "We have two MySQL databases in production. Nobody told them."

Moving a technology to Hold is easy, because it costs nothing on that day. Really removing it costs real engineering time. If nobody pays for that time, Hold becomes a museum. NexaCorp's rules:

1. **Hold means "no new usage", not "rewrite now".** Existing systems keep running safely until their turn in the wave plan.
2. **Every Hold item has a list of where it is used.** It shows which apps or databases use it, who owns them and how big each one is. Azure Resource Graph and tags give most of this.
3. **Every Hold item has an end date** tied to a wave in the modernisation plan, not to hope.
4. **Retiring is paid for** from the 20% modernisation capacity (see capacity planning below). Teams are not expected to retire things in their spare time.
5. **The platform team provides a migration kit**, such as a MongoDB-to-Cosmos-DB guide or an AngularJS-to-React component bridge. Then each team does not solve the same move alone.
6. **Moving when you have the chance is encouraged.** If a team is rewriting part of a Vue app anyway, it moves to React then.
7. **Celebrate removals.** The quarterly radar note starts with "retired this quarter", not "added this quarter".

> **Aha!** The number that matters is not "how many blips are on Adopt". It is **"how many engines and frameworks are in production", and whether that number is going down.** NexaCorp has a target for the end of year 3. It wants to go from 8 database engines to 4. It also wants to go from 5 front-end frameworks to 2: React for new work, plus Angular tolerated.

> **Boundary check:** a radar guides choices; it does not force them. Forcing is the job of guardrails such as Azure Policy, and only for closed roads. A radar also gets old quickly: if it has not changed in two quarters, teams stop reading it.

**Edge cases and exceptions:**

- **A vendor changes the facts between releases.** A product announces the end of support, or changes its licence. Do not wait for the quarterly release: publish a Hold early, with a short note.
- **Hold items with nowhere to move to.** Moving something to Hold before the replacement is on Adopt leaves teams stuck. Pave the replacement first, as the TAG rule requires.
- **Bought products on the radar.** SaaS such as AuthPilot and NotifyHub belong on the radar, but their "ring" is really a buying decision from [Chapter 4](#ea-build-buy). Link to it and do not argue it again.

> **Mini-challenge:** MySQL moved to Hold in month 4 with two databases in production. In month 9, a team asks to create a third, "just for a small internal tool". What should happen, in the technology and in the process?

<details><summary>Answer</summary>

In the technology: the Azure Policy deny rule on new MySQL flexible servers in application landing zones blocks it. The two existing databases are excused, with an end date that matches their wave 2 retirement.

In the process: the team uses PostgreSQL from the golden path. If it has a real reason for MySQL, it can write an ADR and ask the TAG. But a "small internal tool" is exactly where the paved road is cheapest.

</details>

> 🔗 **Deep dive:** Choosing *which* data stores belong on the radar is a system design question about data models and workloads. See [System Design · Ch 5 · Polyglot persistence](#sd-storage-engines/h-5-polyglot-persistence) (using different databases for different jobs) and [System Design · Ch 5 · Which Azure service for which model](#sd-storage-engines/h-which-azure-service-for-which-model). The governance answer here is "polyglot by exception, not by accident".

### Golden paths: Ritu's team makes the standard the shortcut

**In plain English:** a golden path is a ready-made route for a common job, such as creating a new service. Teams use it themselves, and all the right defaults are already set up. This makes the standard choice the fastest choice.

**The everyday analogy:** a meal kit comes with every ingredient measured and a recipe card. You can still cook from the beginning, but on a Tuesday night most people will not. A meal kit, however, is the same for everyone. A golden path must allow changes, or teams copy it and change it, and the copies grow apart.

A radar alone is a list of opinions. **Ritu's platform team** turns it into something teams *feel*: a **golden path**. It is a supported way to do a common job from start to end, with choices already made, that teams run themselves.

The idea comes from Spotify's engineering culture. It is now central to **platform engineering**: treating internal tools as a product, with users, a roadmap and a product manager. In *Team Topologies* words, the platform team offers its golden paths **as a service** to stream-aligned teams. It is not a gate those teams must pass.

NexaCorp's first golden path covers the most common job: **"create a new backend service that can go to production"**. Here is what a team gets from one command or one web form:

| Golden path ingredient | What it does | What it replaces |
|---|---|---|
| **Repository template** | C# service starter code, Dockerfile, tests, `CODEOWNERS`, PR template and an ADR folder | Copying a "similar" service and deleting half of it |
| **Infrastructure as code** | Bicep modules for Container Apps, Azure SQL or PostgreSQL, Key Vault and managed identity, built on Azure Verified Modules | Resources built by hand in the portal |
| **Pipeline templates** | Build, test, security scan, deploy to dev, test and production with approvals | Five different pipeline styles |
| **Landing zone placement** | The service goes into the right subscription, with Azure Policy and networking already applied | A two-week ticket to the cloud team |
| **Observability by default** | OpenTelemetry, dashboards and alerts connected to Azure Monitor | "We'll add logging later" |
| **Security by default** | Managed identity, no secrets in config, private endpoints, Defender for Cloud turned on | A security review that finds all of these in month 3 |
| **Catalogue entry** | Owner, on-call, capability, data classification and radar technologies used | A spreadsheet nobody updates |

> **Why Bicep, and not Terraform?** NexaCorp's golden path builds only Azure resources. Bicep supports new Azure functions on the first day, and it has no state file to store, lock and protect. Terraform is stronger with several providers, and its plan shows clearly what it will delete. **I'd change when** a second cloud arrives, or the platform team already knows Terraform well. Two tools for the same resources are the worst choice. [Duel in detail](#why-monitor/h-bicep-or-terraform)

One of Amit's engineers described in a retrospective how creating a new service felt before and after the first golden path:

```mermaid
journey
  title Creating a new service, month 4 vs month 9
  section Before the golden path
    Find a similar repo to copy: 2: Engineer
    Ticket for subscription and network: 1: Engineer, Cloud team
    Wait two weeks for access: 1: Engineer
    Security review finds secrets in config: 1: Engineer, Security
    First production deploy in week 3: 2: Engineer
  section After the golden path
    Fill one form in the developer portal: 5: Engineer
    Repo, pipeline and infra created: 5: Engineer, Platform
    Policy and identity already compliant: 4: Engineer, Security
    First production deploy on day 2: 5: Engineer
```

The golden path did more for the radar than any order could. Teams *chose* Azure SQL and PostgreSQL because the template created those databases in four minutes, with backups, encryption and access reviews already done. Choosing MongoDB Atlas meant a ticket, a Security review and doing the on-call yourself.

> **Aha!** A golden path is how a technology strategy reaches the keyboard. Your strategy may say "Azure SQL is the default". But if creating an Azure SQL database still takes a ticket and two weeks, your real strategy is "whatever is fastest", and teams will follow the real one.

Platform engineering can also fail in its own ways:

- **Building a platform nobody asked for.** Start with the most painful and most common journey, found by interviewing teams. NexaCorp started with "new service" because every team created two or three a year, and each one took three weeks.
- **The thickest possible platform.** *Team Topologies* recommends the **thinnest viable platform** (the smallest one that does the job). Sometimes that is a wiki page and three templates, not a huge Kubernetes system.
- **No product management.** Ritu gave the platform a product manager in month 5. They track how many teams use it, the time to first deployment and how happy users are, like for any product.
- **Forcing people to use it.** Ritu measures success by teams choosing to use it. If teams avoid the golden path, that tells her it needs work.

#### Worked example: the cost of a new service, before and after

NexaCorp creates about 40 new services a year. Before the golden path, each took about 3 weeks from a new repository to the first production deployment. After it, the target is 2 days.

| | Before | After |
|---|---|---|
| Elapsed time per new service | about 3 weeks | about 2 days |
| Elapsed time across 40 services a year | about 120 weeks of waiting | about 80 days |
| Security findings per new service at first review | Several, found late | Few, because defaults are compliant |
| Databases chosen | Whatever the copied repo used | Azure SQL or PostgreSQL, because the template creates them |

Not all of the waiting time is engineering work, but much of it is: chasing tickets, copying and deleting, fixing review findings. The time saved is part of how the "share of time on core" target moves from about 40% towards 60%.

> **Boundary check:** a golden path covers the common journey, not every journey. The first one covered only "new backend service". A team building a batch pipeline or a mobile back end got less help. Be honest about what is paved, and publish what comes next on the platform roadmap.

**Edge cases and exceptions:**

- **Day 2 matters more than day 1.** A template that creates a service but never updates it leaves 40 services on 40 versions of the template. Plan how upgrades reach existing services, for example with shared pipeline templates and versioned modules.
- **The golden path breaks.** When creating resources fails, every team depends on the platform team. Treat it as a product with its own SLO (service target) and on-call.
- **Old services cannot use it.** LedgerOne will not fit the new-service template. Offer parts (pipelines, observability) without asking for the whole path.

> **Mini-challenge:** After six months, 60% of new services use the golden path. The other 40% copy an older service. Ritu's manager suggests making the golden path mandatory (required). What would you check first?

<details><summary>Answer</summary>

Why the 40% avoid it. Interview those teams. Perhaps the template lacks something they need (a message consumer, a scheduled job), or setup is slow for one type of service.

Teams choosing to use it is the sign that the product works. Forcing them would hide that sign and lead to private copies. Fix the gaps, then measure again.

</details>

> 🔗 **Deep dive:** Infrastructure as code is the recipe behind every golden path. It is covered in [Services · Ch 9 · Infrastructure as code: the recipe, not the meal](#services-deployments/h-infrastructure-as-code-the-recipe-not-the-meal) and [Azure AI Playbook · Step 8: infrastructure as code with Bicep and azd](#azure-workbench/h-step-8-infrastructure-as-code-with-bicep-and-azd). A platform team can hide messaging complexity behind a standard runtime. See [Messaging · Ch 9 · The platform team's answer](#messaging-dapr-keda/h-the-platform-team-s-answer).

### How to measure whether a platform team helps

A platform team builds shared tools so that product teams can ship more easily. It's easy to report activity: services moved, pipeline runs, uptime. These show that the platform is busy and running. They don't show that anyone's work got better. Two hundred pipeline runs might mean that each one fails twice and is started again.

Measure outcomes, which are changes that users of the platform can feel. Take a starting number before you change anything, or you'll have nothing to compare with.

| Activity (easy to count) | Outcome (worth asking about) |
|---|---|
| Services moved to the platform | Days from a new repository to production |
| Pipeline runs | Time from a finished change to customers |
| Tickets closed | How often a developer waits for another team |
| Templates published | Share of teams who choose the template again |

Ask developers directly too. "If you were free to choose, would you use it?" is a hard and useful question. When teams haven't moved yet, their numbers can serve as a comparison. Be careful, because early adopters are often the keen teams with easier services.

**Put the cost beside the gain.** Suppose, for illustration, five platform engineers cost about 100 working days a month. If 80 developers each save two days a month, that's 160 days, and it pays. If each saves an hour, it doesn't yet.

**How to see that it works.** Review the same few numbers every quarter. If activity rises and outcomes stay flat, stop adding features and watch a team use the platform. Don't turn one number into a target on its own, or people will improve the number instead of the work.

### Application portfolio rationalisation: TIME

**In plain English:** TIME sorts every application into four boxes by asking two questions: how much does the business need it, and how healthy is it technically? The box tells you whether to build on it, fix it, leave it alone or remove it.

**The everyday analogy:** clearing out a wardrobe. The good coat you wear every week stays and gets new buttons (invest). The favourite jacket with a broken zip goes to be repaired (migrate). The old jumper that is fine but rarely worn stays at the back (tolerate). The shirt you have not worn in three years goes to a charity shop (eliminate). Clothes, however, do not have users. An application with five users can still be critical if those five are the finance team at year end.

The radar manages *technologies*. Now look at the *applications* built with them. NexaCorp's EA repository from [Chapter 2](#ea-capabilities) lists about **120 applications and services**, including SaaS. Some are very important, some are duplicates, and a few have had no logins for a year.

Gartner's **TIME** model is the simplest useful way to sort a portfolio (all your applications). Score each application on two questions:

- **Business value:** how much the capabilities it supports matter, how many users it has and how much income depends on it. Product and business owners score this.
- **Technical fitness:** how easy it is to maintain, its security, its running cost, whether people have the skills, and whether it uses Hold technologies. Engineering and architecture score this.

Then put it in one of four boxes:

| | **Low technical fitness** | **High technical fitness** |
|---|---|---|
| **High business value** | **Migrate**: valuable but built on a weak base. Modernise it. | **Invest**: valuable and healthy. Build on it. |
| **Low business value** | **Eliminate**: costs more than it gives. Retire or replace it. | **Tolerate**: fine as it is. Keep it running cheaply; do not invest. |

"Our quote tool is under Tolerate," somebody from sales operations says. "Did we do something wrong?"

"No," you say. "It works, and it costs little. The best thing we can do is leave it alone."

```mermaid
quadrantChart
  title NexaCorp TIME assessment, top applications
  x-axis Low technical fitness --> High technical fitness
  y-axis Low business value --> High business value
  quadrant-1 Invest
  quadrant-2 Migrate
  quadrant-3 Eliminate
  quadrant-4 Tolerate
  LedgerOne core: [0.12, 0.8]
  Surviving payments service: [0.78, 0.92]
  SMB customer app: [0.8, 0.88]
  Pricing engine: [0.6, 0.88]
  ClaimFlow: [0.7, 0.72]
  Data warehouse on VMs: [0.28, 0.7]
  Fraud graph: [0.62, 0.68]
  Broker portal AngularJS: [0.1, 0.6]
  Duplicate payments service: [0.45, 0.3]
  Internal quote tool Vue: [0.62, 0.35]
  HR and payroll SaaS: [0.82, 0.3]
  Shadow analytics app: [0.12, 0.25]
  Marketing microsite: [0.42, 0.12]
  Notification scripts: [0.08, 0.4]
```

A few honest notes about TIME:

- **Scores are judgements.** Use a short scoring guide (rubric), with five questions per axis, each scored 1–5, and have two people score separately. The value is in the discussion, not the decimal places.
- **The surprises are in "Eliminate".** NexaCorp found 16 applications there, out of about 120. Nine of them were SaaS subscriptions with fewer than five active users, and three were shadow IT (tools nobody approved). Removing them cost little and freed licences, reduced the places attackers can reach, and freed attention. That made it the cheapest first success of the whole strategy.
- **"Migrate" is where the money goes.** LedgerOne, the data warehouse and the broker portal are all high value on weak bases. ClaimFlow, however, landed in Invest: healthy enough, as long as Chapter 4's "customise to death" trap is stopped now. The Migrate ones need a *how*, which is where the 7 Rs come in.
- **"Tolerate" is a real decision, not neglect.** The internal quote tool works. It is built on Vue, which is on Hold, but rewriting it would give customers nothing new. It stays until it needs a big change, and then it moves to React.

#### Worked example: scoring the broker portal

Two people score the broker portal separately with the guide in Template 3, five questions per axis, each 1 to 5. Then they agree a final score. Illustratively:

| Business value question | Score | Technical fitness question | Score |
|---|---|---|---|
| Capability criticality | 4 | Radar status of its technologies | 1 (AngularJS, Hold) |
| Revenue dependency | 3 | Security posture | 1 |
| Number of users | 3 | Change failure rate | 2 |
| Regulatory necessity | 2 | Cost to run per user | 1 |
| Strategic fit | 3 | Availability of skills | 1 |
| **Average** | **3.0** | **Average** | **1.2, rounded to 1** |

Business value 3 is in the middle. So the question that decides is: "would we rebuild it if it disappeared tomorrow?" 2,000 brokers use this portal every day, so the answer is yes. It is Migrate, not Eliminate. The discussion that settled it took ten minutes. The numbers only set it up.

> **Boundary check:** TIME shows value and fitness today only. It does not tell you **how** to move an application (that is the 7 Rs) or **when** (that is the waves and capacity). And it looks at each application alone. So it can miss that two "Tolerate" apps are duplicates that together cost more than one "Invest" app.

**Edge cases and exceptions:**

- **SaaS in the portfolio.** Bought applications are scored on technical fitness too: vendor health, quality of the connections, exit cost. ClaimFlow scored well only after Chapter 4's stop on new customisation.
- **Shared parts.** A library or platform used by 30 apps is not an application. Put it on the radar, not in TIME.
- **Middle scores.** Many apps get 3 on one axis. Use a tie-breaker question, like the one above, and do not pretend the decimals matter.

> **Mini-challenge:** The HR and payroll SaaS scores business value 2 and technical fitness 4, so it is in Tolerate. A manager says it should be Eliminate because "HR isn't core". Who is right?

<details><summary>Answer</summary>

Tolerate stays. "Not core" means do not invest or customise, not "switch off". Payroll is necessary, the product is healthy and cheap to keep, and replacing it would cost effort with no benefit to customers. Eliminate is for things that cost more than they give, such as SaaS subscriptions with fewer than five active users.

</details>

> **Watch out!** TIME becomes political very quickly. Nobody wants their application called "Eliminate". Say it is a statement about **the application**, not the team. Every Eliminate comes with a plan for the people: what they will work on next. The duplicate payments service is in Eliminate because the *company* built the same thing twice, not because Amit's team did bad work.

### Legacy modernisation: the 7 Rs

**In plain English:** the 7 Rs are the list of ways to deal with an old application. You can switch it off, keep it, or move it as it is. You can move it onto a managed platform, tidy the code, redesign it, or swap it for a product. The right choice depends on deadlines, risk and value, not on which sounds most modern.

**The everyday analogy:** moving house. Some things go to the rubbish dump (retire). Some stay in the attic for now (retain). Most go in the van as they are (rehost). You swap the old boiler for a modern one while you are at it (replatform). You reorganise the messy kitchen (refactor), rebuild the extra room (rearchitect), and simply buy a new washing machine to replace the broken one (replace). When you move house, the old house stops mattering. In a migration, the old system keeps running and changing while you move it.

The "Rs" started with Gartner's five migration options around 2010. AWS made the "6 Rs" and later "7 Rs" popular, and Microsoft's Cloud Adoption Framework has its own version. The lists differ a little; some include "relocate" or "rebuild". NexaCorp uses these seven:

| R | What it means | Effort and risk | NexaCorp example |
|---|---|---|---|
| **Retire** | Switch it off. Archive (store away) the data if required. | Lowest | Shadow analytics app; the four notification scripts |
| **Retain** | Keep it as it is, for now, on purpose | Low | HR and payroll SaaS; the internal quote tool on Vue |
| **Rehost** ("lift and shift") | Move it to new infrastructure without changing the code | Low to medium | LedgerOne VMs out of the colocation facility, onto Azure VMs |
| **Replatform** ("lift, tinker and shift") | Swap the platform underneath for a managed service, with small code changes | Medium | SQL Server on VMs to Azure SQL Managed Instance; Cassandra to Cosmos DB |
| **Refactor** | Reorganise the code without changing what it does, so it is easier to maintain | Medium | Pricing engine: split into modules, add tests |
| **Rearchitect** | Change the architecture a lot, often by taking services out | High | LedgerOne billing moved bit by bit into new services |
| **Replace** | Swap it for a product, usually SaaS | Medium, mostly data and process | Document generation service replaced by a product; marketing microsite moved to a CMS |

> **Why Managed Instance, and not Azure SQL Database?** Replatform means small code changes. Old servers often have SQL Agent jobs, linked servers and queries over several databases. Managed Instance runs them, and Azure SQL Database doesn't. Azure SQL Database starts faster, scales further and can sleep, but you pay with rewriting. **I'd change when** only a few jobs need a rewrite, or the app is new. [Duel in detail](#why-sql/h-azure-sql-database-or-managed-instance)

Here is the decision tree NexaCorp's architects walk through for each "Migrate" or "Eliminate" application:

```mermaid
flowchart TD
  A["Application in<br/>Migrate or Eliminate"] --> B{"Does anyone<br/>still need it?"}
  B -->|"No"| R1["Retire"]
  B -->|"Yes"| C{"Must it change in<br/>the next 18 months?"}
  C -->|"No"| R2["Retain and review yearly"]
  C -->|"Yes"| D{"Does a product fit<br/>better than our code?"}
  D -->|"Yes"| R3["Replace<br/>see Chapter 4"]
  D -->|"No"| E{"Hard deadline<br/>such as a datacentre exit?"}
  E -->|"Yes"| R4["Rehost now<br/>modernise later"]
  E -->|"No"| F{"Is the platform the<br/>main problem, not the code?"}
  F -->|"Yes"| R5["Replatform"]
  F -->|"No"| G{"Can the design meet<br/>3 years of demand?"}
  G -->|"Yes"| R6["Refactor"]
  G -->|"No"| R7["Rearchitect<br/>strangler fig"]
```

The interesting case is **LedgerOne**, which gets *two* Rs, one after the other. It runs on VMs in a colocation facility whose contract ends in year 2. A full rearchitecture cannot finish by then. So the plan is:

1. **Rehost LedgerOne in wave 1** (months 4–9 of the programme) to meet the deadline. Nothing about its design changes. It just moves into an Azure landing zone, using Azure Catalyst (formerly Azure Migrate).
2. **Rearchitect it from wave 3** by strangling it (replacing it bit by bit), one capability at a time. Start with billing, which changes most often and hurts customers most.

Rehosting first can feel like wasted work, because you move something you plan to replace. But it takes a hard deadline off the critical path. It also puts LedgerOne inside the landing zone, with its policies, monitoring and network, *before* the strangler work starts. The two-step method is common for exactly that reason.

> **Boundary check:** the 7 Rs describe **what** happens to an application, not how risky the journey is. A "replatform" of a database with hidden stored procedures (code inside the database) can be riskier than a "refactor". Before you trust the label, find the size of each move with a discovery step, such as Azure Catalyst's dependency analysis.

**Edge cases and exceptions:**

- **Hidden dependencies.** Discovery for the colocation VMs found two forgotten connections to LedgerOne. Keep time free for surprises, because discovery always finds some.
- **Licences that cannot move.** Some software licences are tied to hardware or to a way of hosting. Check the terms before rehosting, or the "cheap" option brings an expensive bill.
- **Data gravity.** (Large data is hard to move.) Moving the application is easy. Moving years of data, with limits on downtime, is not. Plan data migration as its own stream of work.

> **Watch out!** "Lift and shift, then optimise" has a well-known failure: the "optimise" never happens. You are left running VMs shaped for a data centre at cloud prices. Chapter 6 deals with what that does to the bill. NexaCorp's protection is to give the rearchitect wave a start date and named people *in the same plan* as the rehost. It also puts the follow-on wave on the CFO's roadmap, not only engineering's.

> 🔗 **Deep dive:** You can replace an old system safely, bit by bit, with routing, branch by abstraction and anti-corruption layers. See [Design Patterns · Ch 6 · Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig) and [Services · Ch 2 · Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern). Moving data out of an old system safely is in [Services · Ch 3 · Migrating data out of the monolith safely](#services-data/h-migrating-data-out-of-the-monolith-safely). There is a full migration plan with no downtime for a 15-year-old .NET monolith. See [Services · Interview · Principal · Q60](#services-interview-principal/h-q60-plan-the-migration-of-a-15-year-old-net-monolith-to-azure-services-with-zero-downtime). AI agents can speed up large migration programmes. See [Agentic SDLC · Ch 13 · Step 6: migration programmes with agents](#agentic-legacy/h-step-6-migration-programmes-with-agents).

> **Mini-challenge:** The broker portal is built on AngularJS (on Hold, no longer supported), has medium-high business value, and 2,000 brokers use it every day. Arjun wants to rewrite it in React in one go: "six months, clean slate". Which R would you choose, and how would you lower the risk?

<details><summary>Answer</summary>

It is a **Rearchitect** (a rebuild of the front end), but not in one go. Rewriting a heavily used application all at once ("big bang") often fails. The old system keeps changing while the new one is being built, and it takes far longer than planned to match it.

Lower the risk with a **strangler fig for the front end**:

- Put a routing layer in front of the portal.
- Rebuild one user journey at a time in React. Start with the busiest or most often changed one, such as "submit a quote".
- Send those pages to the new app, and keep the rest on AngularJS until their turn.

Join this with the Chapter 4 identity decision. Move brokers to the new login *first*, so both apps share one session. Add an end date for AngularJS to the radar, and pay for the work from the modernisation capacity.

Arjun gets his clean slate, one journey at a time.

</details>

> 🔗 **Deep dive:** You can migrate a front end without a big-bang rewrite. Micro-frontends (splitting a front end into small apps) can help or hurt. Both topics are covered in [React · Ch 17 · Architecture at scale and migrations](#react-architecture/h-how-it-works-in-plain-english) and [Angular · Ch 15 · Monorepos and micro-frontends](#ng-micro-frontends/h-modern-vs-legacy-and-the-trade-offs).

### From a 3-year vision to quarterly roadmaps

**In plain English:** a roadmap people believe is exact about the near future, rough about the middle and shows only direction for the far future. And it promises results, not lists of things to build.

**The everyday analogy:** a weather forecast. Tomorrow's is exact to the hour. Next week's gives a rough picture. For next season you get only the general climate: "warmer and wetter than usual". Nobody trusts a forecaster who gives the temperature for each hour of a day in March next year. The weather doesn't listen to the forecast. People do listen to a roadmap, and plan with it, so a false date does real harm.

Divya complained that the roadmap was a list of features nobody believed. Rajesh asked "when you say next quarter, can I believe you?" Both problems have the same fix. You need **roadmaps that promise results, are honest about what is uncertain, and are checked against capacity**.

#### Start with a vision executives can repeat

A good 3-year technology vision fits in two sentences, and the CEO can repeat it without notes. NexaCorp's:

> **By the end of year 3, any NexaCorp team can take an idea to a production service in a day. The service is compliant and observable. It runs on four data stores and one front-end framework. So most engineering time goes to the core capabilities customers choose us for: risk pricing, embedded insurance and fast claims.**

It has points you can measure:

- **Lead time for a new service:** from about 3 weeks to 1 day.
- **Database engines:** from 8 to 4.
- **Front-end frameworks:** from 5 to 2.
- **Share of engineering time on core capabilities:** from about 40% (estimated from Chapter 2's map of capability spend) to over 60%.
- **Applications:** from about 120 to under 90.

#### Now, next, later instead of fake dates

The **now, next, later** roadmap format, made popular by Janna Bastow, replaces a Gantt chart (bar chart of dates) of promises with three honest time periods:

- **Now** is this quarter and the next one. It is promised, has people and has dates.
- **Next** is about the two quarters after that. It is planned and put in order, but dates are targets, not promises.
- **Later** is anything after that. It sets direction and the results you are aiming for. There are no dates, because a date there would be made up.

For example, "duplicate payments service retired" stands under Now, with a date. "AngularJS gone" stands under Later, and nobody writes a month next to it.

```mermaid
timeline
  title NexaCorp technology roadmap, from month 4
  section Now, committed
    Q2 and Q3 of year 1 : New service live in 2 days via golden path
                        : Duplicate payments service retired
                        : Radar v1 live, no new engines without an ADR
  section Next, planned
    Q4 of year 1 and Q1 of year 2 : LedgerOne out of colocation with no customer downtime
                                  : One customer login across app, broker portal and renewals
                                  : Database engines down from 8 to 6
  section Later, direction
    Year 2 and year 3 : LedgerOne billing switched off, replaced by new services
                      : Broker portal on React, AngularJS gone
                      : Four database engines, most engineering time on core
```

#### Outcomes, not features

We made one biggest change to NexaCorp's roadmap. We rewrote every line from a **feature** ("build X") into an **outcome**, or result. An outcome says "customers or teams can now do Y, measured by Z". Melissa Perri's *Escaping the Build Trap* (2018) makes the case in detail.

| Old feature-style item | New outcome-style item | Measure |
|---|---|---|
| "Build Kubernetes platform" | "Teams deploy a new service to production in under 2 days" | Median time from repo creation to first production deploy |
| "Migrate MongoDB" | "No customer personal data in unmanaged data stores" | Count of personal-data stores outside landing zones (target: 0) |
| "Rewrite broker portal" | "Brokers submit a quote in under 3 minutes on a supported framework" | Quote submission time; share of portal traffic on React |
| "Extend AuthPilot to every app" | "SMB customers use one login across app, portal and renewals" | Share of sign-ins on the unified login; login-related support tickets |
| "Upgrade LedgerOne servers" | "Leave the colocation facility before the contract ends, with no customer downtime" | Applications remaining in colocation; minutes of customer downtime |

> **Aha!** Outcome items survive incidents and audits better than feature lists. If the payments incident takes three weeks, you can still meet "teams deploy in under 2 days" with a smaller scope. "Build Kubernetes platform" just moves to later. Outcomes give teams room to find a cheaper way to the same result. That is why executives start to believe them.

#### Worked example: rewriting one roadmap line

Take the old item "Migrate MongoDB". Rewritten, it becomes "No customer personal data in unmanaged data stores". It is measured by the number of personal-data stores outside landing zones, with a target of 0.

Now see what the outcome allows. In month 6, the team finds that the shadow analytics app's reports can move to Nisha's data platform. So that MongoDB cluster is **retired**, not migrated, three weeks faster.

With the old wording, this would have looked like a missed item. With the new one, it is the result delivered early.

> **Boundary check:** outcomes are not an excuse to be vague. "Better developer experience" is an outcome that nobody can ever miss or meet. Each needs a measure, a starting value and a target, as in the table above. And some promises really are dates, such as the end of a contract or a legal deadline. Keep those as dates.

**Edge cases and exceptions:**

- **Executives who want a Gantt chart.** Give them dates for Now, and show Next and Later as time periods. Explain that you will add dates as items move into Now.
- **Outcomes that depend on another team.** "One customer login" depends on AuthPilot work in another roadmap. Name the dependency on the line, or it will surprise you.
- **Measures that cannot be measured yet.** If there is no data for a measure, the first piece of work is to create it.

> **Mini-challenge:** Rewrite "Build developer portal" as an outcome with a measure.

<details><summary>Answer</summary>

Something like: "Engineers find the owner, docs and on-call for any service in under a minute". Measure it by timing a sample of searches, or by catalogue coverage (the share of services with a complete entry).

A portal might meet the outcome, or a better catalogue and search might. It leaves room for the cheaper way.

</details>

### Dependency and capacity planning: the reality check

**In plain English:** before you promise a date, check what must happen first and who will actually do the work. If more work is wanted than there are people, decide what moves now, not after it is late.

**The everyday analogy:** a wedding planner books the hall before printing invitations, and checks that the food company can serve 150 before promising 150 guests. And a food company will tell you "no" clearly. Engineering teams often promise too much without saying so, so you must measure capacity yourself.

A roadmap is a promise. The fastest way to break a promise is to make it without checking two things:

- **What must happen first?** These are the dependencies.
- **Who will do it?** That is capacity.

#### Dependencies

You and Ritu drew the dependencies between the big roadmap outcomes on a whiteboard. They looked like this:

```mermaid
flowchart LR
  LZ["Landing zones ready"] --> GP["Service golden path v1"]
  LZ --> RH["Rehost LedgerOne<br/>with Azure Catalyst"]
  RH --> CX["Colocation exit"]
  DP["Data platform<br/>Nisha"] --> DW["Data warehouse<br/>replatformed"]
  DW --> CX
  DP --> SA["Shadow analytics<br/>retired"]
  GP --> PAY["Duplicate payments<br/>service retired"]
  ID["AuthPilot for every<br/>customer login"] --> BP["Broker portal<br/>on React"]
  NS["notify-adapter<br/>on NotifyHub"] --> LB["LedgerOne billing<br/>strangled"]
  RH --> LB
  GP --> LB
```

Three things stood out:

- **Almost everything waits for the landing zones.** So Ritu's landing-zone work moved to the top of the "now" column. It went ahead of the developer portal she was excited about.
- **Leaving the colocation facility depends on Nisha's data platform.** That was not in the technology roadmap at all; it was in the data roadmap. Two roadmaps with a hidden dependency between them is how deadlines get missed.
- **LedgerOne billing cannot start** until the `notify-adapter` from Chapter 4 is live, because renewal notices and billing letters come from the same flow.

#### Capacity

NexaCorp has about **260 engineers**. You agreed a simple split of capacity with Vikram and the VPs:

| Bucket | Share of stream-aligned team capacity | Engineers, approximately | What it pays for |
|---|---|---|---|
| **Roadmap outcomes** | 60% | 144 | Product results that Divya and the VPs put first |
| **Modernisation and debt** | 20% | 48 | The wave plan: retire, rehost, replatform, rearchitect |
| **Run** | 20% | 48 | On-call, incidents, upgrades, support (keeping things working) |
| **Platform team** | separate | about 20 | Golden paths, landing zones, developer portal (Ritu) |

The 20% for modernisation is **not** a vague promise to "fix tech debt when we can". It is given to named waves, checked every quarter, and protected. For example, "we clean up on quiet Fridays" is a wish. "The wave plan gets 30 engineers in Q2" is a plan. If a VP wants to borrow it for a product deadline, Vikram decides the trade-off and it is written down.

Then you compared what the wave plan needs with what is available. The first draft did not fit. ("Engineer-equivalents" means the work of that many full-time engineers.)

| Quarter | Modernisation demand, engineer-equivalents | Supply at 20% | Gap | Decision |
|---|---|---|---|---|
| Q2 year 1 | 30 | 48 | +18 | Spare capacity goes to the eliminate list, which is cheap and fast |
| Q3 year 1 | 44 | 48 | +4 | OK |
| Q4 year 1 | 61 | 48 | −13 | Broker portal rebuild moves back one quarter |
| Q1 year 2 | 55 | 48 | −7 | Two partner squads on a fixed-scope contract for the last part of the rehost |
| Q2 year 2 | 46 | 48 | +2 | OK |

"Why do you show me a minus?" Rajesh asks, with a finger on the 13.

"Because you asked if you can believe us," you say. "We don't have these 13 people. So the broker portal waits one quarter."

"And the next minus, the 7?"

"Two partner squads, for one fixed piece of work. That's written down too."

> **Aha!** Showing the capacity gap *before* promising is what made Rajesh believe the roadmap. Earlier roadmaps were built from wish lists. This one openly said no to some things, such as moving the broker portal back a quarter. That is exactly why people believed the rest.

Here is how the quarterly planning talk now runs, in about 90 minutes:

```mermaid
sequenceDiagram
  participant G as Divya, VP Product
  participant N as Sandeep, VP Commerce
  participant A as Ritu, Platform
  participant Y as You, architect
  participant S as Vikram, CTO
  G->>Y: Top outcomes for next quarter, ranked
  Y->>Y: Map outcomes to capabilities and dependencies
  A->>Y: Platform capacity and golden path dates
  N->>Y: Team capacity after run and on-call
  Y->>S: Demand exceeds supply by 13 in Q4
  S->>G: Which outcome moves to Next?
  G-->>S: Broker portal moves, checkout stays
  S->>Y: Publish the roadmap with the trade-off written down
  Y-->>G: Roadmap v3 with now, next and later
```

> 🔗 **Deep dive:** You can set up and measure the delivery side of the roadmap with the DORA metrics. See [Services · Ch 9 · Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics). For a principal-level answer on tech debt and modernisation roadmaps, see [Services · Interview · Principal · Q43](#services-interview-principal/h-q43-what-s-your-strategy-for-tech-debt-and-a-modernisation-roadmap). [Chapter 10](#ea-exec-communication) covers how to show this roadmap to the board, on one page.

#### Worked example: reading the capacity table

The 20% modernisation bucket is 48 engineer-equivalents. That is 20% of the 240 people in stream-aligned teams, because the platform team of about 20 is counted separately. In Q4 of year 1, the wave plan asks for 61.

That is a gap of 13, about a quarter of the bucket. Three ways to close it were discussed:

| Option | Effect | Cost |
|---|---|---|
| Borrow 13 from roadmap outcomes | Gap closed | Product outcomes are late; Divya's decision, not yours |
| Hire contractors for 13 | Gap closed, eventually | Time to learn the work; knowledge leaves with them |
| Move the broker portal rebuild back a quarter | Gap closed | AngularJS stays a quarter longer; it is not on the colocation critical path |

They chose the third, because the dependency map showed that leaving the colocation facility did not depend on the broker portal. In Q1 of year 2, a gap of 7 engineers remained. The answer there was partner squads for the last part of the rehost.

Capacity planning is mostly this: knowing which items can move without breaking a deadline that cannot.

> **Boundary check:** engineer-equivalents are a rough unit. One engineer cannot simply replace another. For example, a React engineer cannot take over a Cassandra cluster on Monday. And adding people to late work often makes it slower at first. Use the split to find impossible plans, not to plan each person's days.

**Edge cases and exceptions:**

- **Skills, not the number of people.** Wave 2's move to SQL Managed Instance needs database skills, and NexaCorp has two specialists. Check rare skills separately from total capacity.
- **Run eats modernisation.** A bad quarter of incidents pushes run work above 20%, and the first to lose is the modernisation bucket. Compare actual with planned every quarter, so the loss can be seen.
- **The platform team as a bottleneck.** About 20 people serve 240. If every wave needs platform work in the same quarter, the platform team is the real limit, whatever the stream-aligned numbers say.

> **Mini-challenge:** In month 7, Sandeep wants to borrow half of Commerce's modernisation capacity for two months to meet a partner launch date. What do you say?

<details><summary>Answer</summary>

Do not say no automatically. Borrowing can be the right business choice. Make the trade-off **clear and written down**:

1. Check the dependency map. Which wave items will be late, and are they on a critical path, such as leaving the colocation facility?
2. If they are not on the critical path, agree the loan for a **fixed period**, with a named **payback quarter**, recorded in the roadmap.
3. If they are on the critical path, take it to Vikram with both options and what each one leads to. The decision is his, not yours.

The mistake to avoid is a quiet loan that is never paid back. That is how the 20% becomes 0% and the Hold items stay for ever.

</details>

### Showing executives that modernisation is moving

**In plain English:** modernisation means replacing or improving old systems. Executives need to see what has changed for the business, not how busy the teams were.

**The everyday example:** a house renovation report that says "200 hours worked" tells you little. "The new kitchen works and the old boiler is gone" tells you a lot.

Pick a few measures of movement and result, and record today's value before you start:

| What to show | Example measure |
|---|---|
| Work moved | Share of traffic, or of business capabilities, on the new design |
| Old things gone | Applications and databases switched off, and the money saved |
| Delivery | How often you release, and how long a change takes to reach users |
| Cost to serve | Cost per order or per customer |
| Risk | Unsupported parts removed, serious incidents |

Then report like this:

1. Put it on one page, once a quarter.
2. Show the trend, not one number.
3. Tie each line to the promise in the business case that pays for the work.
4. Say what is behind plan, why, and what you need from the reader.

For example, with numbers for illustration: "40% of orders now use the new service. No old application is off yet, so savings haven't started."

That last sentence matters. While old and new run side by side, cost often goes up. Say so early.

**When to keep it lighter:** a short, small change needs a few lines, not a scorecard.

**The mistake people make:** they count tasks finished or services created. Both can rise while the old system still does all the real work.

### Joining systems after the company buys another

**In plain English:** after a company buys another, you often have two or three of everything. The goal isn't a tidy diagram. The goal is the value the company paid for.

**The everyday example:** two families move into one house. They agree first who needs what, and they don't throw out one kitchen on the first day.

Start with one question: why did we buy them? Customers, a product, people or technology? Protect that thing first. Then work in this order:

1. **Make a simple map.** Business functions, the systems behind each, their owners, and contract end dates.
2. **Secure the basics early.** Sign-in, access removal, security monitoring and legal duties.
3. **Give an early win without a big move.** For example, a shared view that matches customers across the old lists, while each system stays in place.
4. **Decide per system:** keep both, move to one, or replace both. Write the criteria before comparing.
5. **Move in slices,** and give each old system a switch-off date.
6. **Show a roadmap** with now, next and later.

This table shows one possible first half year.

| Months | Focus |
|---|---|
| 1 to 2 | Purpose, map, access and security |
| 3 to 4 | Shared customer view, decision criteria |
| 5 to 6 | Target choices, first slice planned |

**When to leave systems apart:** if the bought business serves a different market, joining may cost more than it gives. Connect only what needs to share data.

**The mistake people make:** they pick the buyer's system by default. The people who know the other one leave, and the value goes with them.

### Where TOGAF fits, briefly

If you have studied TOGAF, you will know this chapter's order of steps.

- The vision and strategy match **Phase A (Architecture Vision)**.
- The target state for business, data, application and technology matches **Phases B–D**.
- TIME and the 7 Rs are the work of **Phase E (Opportunities and Solutions)**.
- The wave plan and roadmap are **Phase F (Migration Planning)**.

You do not need all of TOGAF's documents to do any of this well. But it helps to know that the waves-and-roadmap step has a name. When an auditor or a new board member asks "what's your architecture roadmap and transition plan?", you can point to it.

[Chapter 1](#ea-what-is) covers the ADM (TOGAF's method) in more depth.

## Boundaries, trade-offs and anti-patterns

Not every company needs all these tools. A small one may need one page and one good talk.

**Think of it like this:** when you pack one bag for a trip, choosing what to take also means choosing what stays home.

> [!TIP]
> Write what you will stop doing. A strategy with no such list has not really chosen.

### When to use it

"Do we really need all six?" Sandeep asks.

"Read the middle column, and take only the rows that hurt today," you say.

Sandeep reads for a while. "All six, then."

| Practice | Use it when… | NexaCorp's trigger |
|---|---|---|
| **Written technology strategy** (Rumelt kernel) | About 50+ engineers, several teams making overlapping choices, or an event that forces change, such as leaving a data centre or buying a company | 260 engineers, 22 teams and a colocation deadline |
| **Tech radar with governance** | About 5+ teams; when the same technology question is argued in several teams | 8 database engines and 5 frameworks |
| **Platform team and golden paths** | About 80–100+ engineers, or when setting up a new service takes more than a week and happens many times a year | 3 weeks per new service, about 40 new services a year |
| **TIME portfolio review** | About 50+ applications, or after mergers, or before a drive to cut costs | About 120 applications and services, including SaaS |
| **Modernisation waves with the 7 Rs** | Several old systems, plus at least one hard deadline or a big platform change | LedgerOne in colocation; Hold technologies to retire |
| **Outcome roadmaps with capacity checks** | Whenever executives have stopped believing roadmaps | 9 of 41 items delivered last year |

### When NOT to use it

- **Small companies.** Below about 30 engineers, a CTO's README of "our defaults and why" does the radar's job. A TAG, quarterly releases and a radar website are only for show at that size.
- **Putting every library on the radar.** The radar is for choices that affect the whole organisation: data stores, frameworks, platforms and practices. A date library does not belong there. With too many blips, nobody reads it.
- **Platform teams too early.** A special platform team for 25 engineers often builds a platform nobody needed. Start with shared templates looked after by a group whose members change.
- **TIME on a very small portfolio.** Ten applications do not need a chart with four boxes. They need a talk.
- **Exact dates for "later".** A Gantt chart with dates in year 3 is not a plan. It is a guess that looks like a plan. In the end executives notice, and then they stop believing the near dates too.

> **Ivory tower alert:** The radar can become a tool of power for architects: "Your choice isn't on Adopt, so the answer is no." That is a cage, not a paved road. The test: **can a team go off-road with an ADR in under a week?** If not, your radar is a permission system. Teams will go around it. They did the same with the old 9-week review queue.

### Hard boundaries and failure modes

| Failure mode | Symptoms | The fix |
|---|---|---|
| **Strategy as a list** | 60 approved technologies, 41 roadmap items, no "stop" list | Rumelt's kernel: diagnosis, guiding policy, coherent actions. One page. |
| **The radar museum** | Hold items pile up for years, no end dates, no money | Every Hold item has a list of use, an end wave and paid capacity |
| **Adopt without paving** | The radar says "Adopt X", but using X still takes a ticket and two weeks | Adopt needs the platform team's agreement and a golden path |
| **Golden cage** | Golden path is compulsory, rigid and slow to change; teams copy and change the templates | Platform as a product: measure who chooses to use it and take feature requests |
| **Platform empire** | The platform team builds its own PaaS on Kubernetes for 2 years | Thinnest viable platform: buy or rent first (Chapter 4), build only the glue |
| **Rehost forever** | Lift-and-shift done, "optimise later" never paid for; VMs at cloud prices | Pay for the follow-on wave in the same plan; track it on the CFO's roadmap |
| **Big-bang rewrite** | "Six months, clean slate", then 18 months, and the old features are never matched | Strangler fig, journey by journey, with old and new running side by side |
| **TIME as a weapon** | Teams fight over "Eliminate" labels; people cheat with scores | Score applications, not teams; every Eliminate comes with a plan for people |
| **Capacity loans never repaid** | Modernisation capacity is quietly borrowed for features every quarter | Loans are clear, time-limited, recorded and approved by the CTO |
| **Roadmap by feature** | "Build Kubernetes platform" is late and nobody knows what was lost | Outcomes with measures; the scope can change while the result stays |

### How to choose: the rule

> **Write the strategy as a diagnosis, a guiding policy and a few coherent actions. Publish the choices on a radar that has a clear way in and a paid way out. Pave the defaults before you recommend them. Sort applications with TIME, move them with the 7 Rs in waves, and promise outcomes (not features) only after checking dependencies and capacity.**

## Templates and artefacts

The blank versions are in [the template library](#ea-templates). These are filled in with NexaCorp's month-4 content. In the radar, read the Hold rows first, because each of them needs a way out.

### Template 1: NexaCorp tech radar v1

```markdown
# NexaCorp Technology Radar, v1 (published month 4)

Rings: Adopt | Trial | Assess | Hold
Quadrants: Languages & frameworks | Data stores | Platforms & infrastructure | Techniques & tools
Process: PR to radar repo -> async review -> TAG (fortnightly) -> quarterly release
Retired this quarter: (none yet; first retirements due next quarter)
```

| Quadrant | Blip | Ring | Note and owner |
|---|---|---|---|
| Languages and frameworks | C# on .NET (current LTS) | Adopt | Default for backend services. Platform team |
| Languages and frameworks | TypeScript | Adopt | Default for all front-end and Node tools |
| Languages and frameworks | React with TypeScript | Adopt | Default for **new** web front ends (ADR-0008); shared design system v4 |
| Languages and frameworks | Python | Adopt | Data, ML and scripting. Nisha's team |
| Languages and frameworks | Next.js | Trial | SMB customer app team; review in two quarters |
| Languages and frameworks | Angular (current versions) | Hold | No new apps. The 2 existing apps are tolerated and kept upgraded |
| Languages and frameworks | Vue | Hold | No new apps; internal quote tool tolerated; move to React when it next changes |
| Languages and frameworks | Svelte | Hold | Marketing microsite replaced by a CMS in wave 1 |
| Languages and frameworks | AngularJS | Hold | **Unsupported since end of 2021.** Sunset: broker portal and one internal app, by the end of wave 3 |
| Data stores | Azure SQL Database | Adopt | Default relational store; golden path creates it |
| Data stores | Azure Database for PostgreSQL flexible server | Adopt | Default where PostgreSQL features or skills fit |
| Data stores | Azure Cosmos DB | Adopt | For the workloads and boundaries set in the Chapter 3 ADR |
| Data stores | Azure Managed Redis | Adopt | Cache only, never a system of record |
| Data stores | Azure SQL Managed Instance | Trial | Where SQL Server VMs move to in wave 2 |
| Data stores | SQL Server on VMs | Hold | 2 instances (LedgerOne). Rehost wave 1, replatform wave 2 |
| Data stores | MongoDB Atlas | Hold | 3 clusters: 1 shadow IT with personal data, 1 behind document generation. Retire or migrate in wave 1–2 |
| Data stores | MySQL | Hold | 2 databases. Move into PostgreSQL in wave 2 |
| Data stores | Cassandra on VMs | Hold | Pricing batch. Rehost wave 1, replatform wave 2 |
| Data stores | Neo4j | Hold | No new uses. Fraud graph runs off-road under its own ADR until graph options are reviewed |
| Platforms and infrastructure | Azure Container Apps | Adopt | Default compute for new stateless services (ADR-0002); golden path |
| Platforms and infrastructure | Azure Kubernetes Service | Adopt | Only clusters run by the platform team, for work that Container Apps cannot serve |
| Platforms and infrastructure | Azure Functions | Adopt | Event glue and scheduled jobs |
| Platforms and infrastructure | Azure Landing Zones | Adopt | Every subscription; platform team |
| Platforms and infrastructure | Azure Service Bus | Adopt | Default for commands and workflows between services |
| Platforms and infrastructure | AuthPilot (identity SaaS) | Adopt | Every customer login, through OIDC only (Chapter 4, SRC-004) |
| Platforms and infrastructure | NotifyHub (notifications SaaS) | Adopt | Every customer message, only through `notify-adapter` (Chapter 4, SRC-003) |
| Platforms and infrastructure | Microsoft Entra External ID | Assess | Named fallback for customer identity at AuthPilot's renewal; staff stay on Entra ID |
| Platforms and infrastructure | Azure Communication Services | Hold | Was the exit path behind `notify-adapter`. Microsoft ends its email and SMS in September 2028, so a new exit path is needed (Chapter 4) |
| Platforms and infrastructure | Azure Deployment Environments | Assess | Test environments teams create themselves; platform spike next quarter |
| Platforms and infrastructure | Self-managed VMs for app workloads | Hold | Only for rehosted old systems, with an exit wave |
| Techniques and tools | Architecture decision records | Adopt | Every important decision ([Chapter 3](#ea-adr-rfc)) |
| Techniques and tools | Bicep with Azure Verified Modules | Adopt | Infrastructure as code default |
| Techniques and tools | OpenTelemetry | Adopt | Traces, metrics and logs to Azure Monitor |
| Techniques and tools | Service golden path template | Adopt | Repo, pipeline, IaC and catalogue entry in one step |
| Techniques and tools | Feature flags with Azure App Configuration | Trial | Commerce teams; separate deployment from release |
| Techniques and tools | AI coding assistants on the paved road | Trial | Under the managed set-up in the Agentic SDLC track |
| Techniques and tools | Internal developer portal, Backstage-style | Assess | Platform team to compare build, hosted and bought options using Chapter 4 |
| Techniques and tools | Micro-frontends | Hold | Not by default; ADR required. The broker portal uses a strangler route instead |

> **Why Container Apps as the default, and not AKS?** Most new services need HTTP, a queue and a safe release. Container Apps has scaling by queue and canary built in, and no team touches a cluster. AKS can do more, but each team would need Kubernetes knowledge. So one platform team keeps it for the special cases. **I'd change when** many services need operators, a DaemonSet or special nodes. [Duel in detail](#why-kubernetes/h-aks-or-container-apps)

### Template 2: technology strategy one-pager

```markdown
# NexaCorp technology strategy, years 1-3 (one page)

## Diagnosis
NexaCorp's technology variety has become a tax on every decision. We run
8 database engines, 5 front-end frameworks and 3 login systems. Security
patches and audit evidence multiply with each one; hiring pools fragment;
data is copied between 7 databases by 11 jobs. Roughly 40% of engineering
time reaches the capabilities customers choose us for. Our core system,
LedgerOne, sits in a colocation facility whose contract ends in year 2.

## Guiding policy
Concentrate engineering on our core - risk pricing, embedded insurance and
fast claims - by making a small paved road the easiest road, buying or
renting context (see sourcing decisions), and paying down variety in funded
waves. We will not fund variety for its own sake.

## Coherent actions (next 4 quarters)
1. Publish radar v1: 4 default data stores, 1 default front-end framework;
   every Hold item gets an inventory and a sunset wave.
2. Platform team ships the service golden path (target: 2 days to production).
3. Reserve 20% of stream-aligned capacity for modernisation, run as waves.
4. TIME review of top applications; eliminate 16 low-value apps first.
5. Roadmaps become outcomes with measures, checked for dependencies and
   capacity before commitment.

## What we will stop doing
- Starting new work on Hold technologies
- Building context capabilities in-house without a sourcing decision
- Promising dated features beyond the next two quarters

## How we'll know (year 3 targets)
Lead time for a new service: 3 weeks -> 1 day | DB engines: 8 -> 4 |
Front-end frameworks: 5 -> 2 | Core share of engineering time: ~40% -> 60%+ |
Applications: ~120 -> under 90

Owner: Principal architect | Sponsor: Vikram, CTO | Review: quarterly
```

### Template 3: TIME assessment

Every application has an owner in the last column, also those that will go. Scores go from 1 to 5. BV is business value, scored by product and business owners. TF is technical fitness, scored by engineering and architecture.

| Application | BV | TF | TIME | R | Wave | Owner |
|---|---|---|---|---|---|---|
| LedgerOne core (policy and billing) | 4 | 1 | Migrate | Rehost, then rearchitect via strangler | 1, then 3 | Core platform group |
| Surviving payments service | 5 | 4 | Invest | Retain and invest | — | Commerce |
| Duplicate payments service | 2 | 3 | Eliminate | Retire, merge callers into the survivor | 1 | Amit's team |
| SMB customer app (React) | 5 | 4 | Invest | Retain and invest | — | SMB product |
| Pricing engine | 5 | 3 | Invest | Refactor: modularise, add tests | 2 | Pricing |
| ClaimFlow (bought, customisations growing) | 4 | 4 | Invest | Retain and simplify: freeze new customisations, move custom intake rules into a NexaCorp service | 2 | Claims |
| Data warehouse on SQL Server VMs | 4 | 2 | Migrate | Replatform onto the data platform | 2 | Data (Nisha) |
| Fraud graph (Neo4j and Python) | 4 | 3 | Invest | Retain, under its own ADR | — | Fraud |
| Broker portal (AngularJS) | 3 | 1 | Migrate | Rearchitect: React, journey by journey | 3 | Broker product |
| Document generation (MongoDB Atlas) | 3 | 2 | Migrate | Replace with a product | 2 | Policy servicing |
| Pricing batch (Cassandra on VMs) | 4 | 2 | Migrate | Rehost, then replatform | 1, then 2 | Pricing |
| Internal quote tool (Vue) | 2 | 3 | Tolerate | Retain; move to React when it next changes | — | Sales ops |
| HR and payroll SaaS | 2 | 4 | Tolerate | Retain | — | People team |
| Shadow analytics app (MongoDB Atlas) | 2 | 1 | Eliminate | Retire; reports move to the data platform | 1 | Data (Nisha) |
| Marketing microsite (Svelte) | 1 | 3 | Eliminate | Replace with a CMS product | 1 | Marketing |
| Notification scripts (×4) | 3 | 1 | Eliminate | Retire; callers move to NotifyHub via `notify-adapter` | 1 | Commerce |

Scoring guide, five questions per axis, each scored 1–5 and averaged:

- **Business value:** capability criticality, revenue dependency, number of users, regulatory necessity, strategic fit.
- **Technical fitness:** radar status of its technologies, security posture, change failure rate, cost to run per user, availability of skills.

### Template 4: modernisation wave plan

The axis shows **programme year and month**. Programme month 1 is NexaCorp's month 5. The dates are placeholders that only show relative time.

```mermaid
gantt
  title NexaCorp modernisation waves, programme months
  dateFormat YYYY-MM-DD
  axisFormat Y%y M%m
  section Wave 0 foundations
  Radar v1 published :milestone, w0a, 2001-01-01, 0d
  Landing zones ready :w0b, 2001-01-01, 90d
  Service golden path v1 :w0c, 2001-02-01, 90d
  section Wave 1 retire and rehost
  Retire duplicate payments service :w1a, 2001-02-01, 120d
  Retire shadow apps and scripts :w1b, 2001-03-01, 90d
  Microsite to CMS :w1c, 2001-03-01, 60d
  Rehost LedgerOne and colo VMs :w1d, 2001-04-01, 180d
  Colocation exit :milestone, w1e, 2001-12-15, 0d
  section Wave 2 replatform and replace
  SQL Server VMs to SQL Managed Instance :w2a, after w1d, 150d
  Data warehouse to data platform :w2b, 2001-05-01, 200d
  MySQL consolidated to PostgreSQL :w2c, 2001-09-01, 180d
  Document generation replaced :w2d, 2001-10-01, 150d
  ClaimFlow simplified :w2e, 2001-11-01, 180d
  section Wave 3 refactor and rearchitect
  Broker portal to React by journey :w3a, 2002-01-01, 270d
  LedgerOne billing strangled :w3b, 2001-12-01, 270d
  LedgerOne policy admin strangled :w3d, 2002-08-01, 330d
```

| Wave | Theme | Exit criteria | Capacity, engineer-equivalents | Risk owner |
|---|---|---|---|---|
| 0 | Foundations | Landing zones used by all new subscriptions; golden path used by 3+ teams | Platform team (about 20) | Ritu |
| 1 | Retire and rehost | 16 Eliminate apps gone; LedgerOne and colocation VMs in Azure; colocation left before the contract ends | 30–44 | Principal architect |
| 2 | Replatform and replace | DB engines 8 → 6; data warehouse on the data platform; document generation on a product; ClaimFlow can be upgraded within a quarter of each release | 40–50 | Nisha |
| 3 | Refactor and rearchitect | LedgerOne billing switched off; broker portal fully on React; LedgerOne policy admin being strangled | 45–50 | Sandeep |

### Template 5: quarterly roadmap (now, next, later)

```markdown
# NexaCorp technology roadmap v3 (agreed month 4, quarterly review)

## NOW - committed (Q2-Q3, year 1)
| Outcome | Measure (from -> to) | Owner | Depends on | Capacity |
|---|---|---|---|---|
| New service to production in 2 days | 3 weeks -> 2 days median | Ritu | Landing zones | Platform |
| One payments API for all callers | 2 services -> 1 | Sandeep | Golden path | 12 eng |
| No new engines without an ADR | Radar v1 live; 0 unreviewed new engines | Principal architect | - | TAG |
| Shadow personal-data stores removed | 3 -> 0 outside landing zones | Nisha | Data platform reports | 6 eng |

## NEXT - planned, target dates (Q4 year 1 - Q1 year 2)
| Outcome | Measure | Owner | Depends on |
|---|---|---|---|
| Leave colocation with no customer downtime | Apps in colo: 9 -> 0; downtime 0 min | Principal architect | Rehost, data warehouse move |
| SMB customers use one login | Unified sign-ins: 0% -> 80% | Amit | AuthPilot extension |
| Fewer database engines | 8 -> 6 | Nisha | Wave 2 |

## LATER - direction, no dates (year 2-3)
- LedgerOne billing switched off; billing on new services
- Broker portal on React; AngularJS gone
- Four database engines; most engineering time on core capabilities

## Trade-offs recorded this quarter
- Broker portal rebuild moved from NOW to NEXT (capacity gap of 13
  engineer-equivalents in Q4). Decided by Vikram, month 4.
- Commerce may borrow modernisation capacity for at most 6 weeks for a
  partner launch; payback in Q1 year 2.
```

### Template 6: radar blip proposal (pull request template)

```markdown
# Radar proposal: Azure Deployment Environments -> Assess

- Proposed by: Platform team (Ritu's group)
- Quadrant: Platforms and infrastructure
- Proposed ring: Assess          Current ring: (new)

## Problem it solves
Teams wait days for test environments; 14 long-lived test environments
cost money 24x7 and drift from production.

## Evidence so far
- Platform spike planned; no production use yet
- Fits radar defaults: Bicep, landing zones, Entra ID access

## Cost of variety
- Owned by the platform team; no new skills needed by stream-aligned teams

## Exit if it fails
- Environment definitions are Bicep; can be run from pipelines instead

## Review date
- Two quarters after merge; move to Trial or drop
```

> **Try this Monday:** Run one query to count your database engines in production (the Azure Resource Graph query in the next section is a start). Then ask Finance for SaaS database subscriptions on expense claims. Put the number on a slide with the logos, as Sanjay did. It is the most convincing single slide in this whole chapter.

## The Microsoft and Azure ecosystem

"Which of these do we have to install on Monday?" Ritu asks, with the list in her hand.

"None," you say. "On Monday we only start to count our engines, with one query."

```mermaid
flowchart LR
  subgraph caf["Cloud Adoption Framework"]
    ST["Strategy and Plan"]
    RD["Ready"]
    AD["Adopt"]
    GV["Govern and Manage"]
  end
  ST --> MIG["Azure Catalyst"]
  ST --> LX["EA repository<br/>TIME and lifecycle"]
  RD --> LZ["Azure Landing Zones"]
  RD --> POL["Azure Policy"]
  AD --> AZD["Azure Developer CLI templates"]
  AD --> ADE["Azure Deployment Environments"]
  AD --> GHT["GitHub template repos"]
  GV --> ARG["Azure Resource Graph"]
  GV --> CM["Cost Management"]
  GV --> AM["Azure Monitor"]
```

| Concept in this chapter | Microsoft and Azure tooling | How NexaCorp uses it |
|---|---|---|
| **Strategy, plan and adoption journey** | **Cloud Adoption Framework (CAF)**: methodologies including Strategy, Plan, Ready, Adopt, Govern and Manage, with Secure added in recent versions | Strategy and Plan shape the one-pager and the wave plan. Ready is Ritu's landing zones. Adopt covers migrate and innovate. Govern and Manage connect to [Chapter 7](#ea-governance). The list of methodologies has changed over time, so **check the current docs**. |
| **Discovery, assessment and rehost** | **Azure Catalyst**: finding and assessing servers, databases and web apps, dependency analysis, and migration tools. Recent versions also offer business-case reports (**check the current docs**). | Wave 1: discover the colocation VMs, map dependencies (which showed two forgotten connections to LedgerOne), size the Azure targets and rehost. |
| **Database replatforming** | **Azure Database Migration Service** and the database assessment features in Azure Catalyst (check current tool names) | Wave 2: SQL Server VMs to Azure SQL Managed Instance; MySQL to PostgreSQL. |
| **Landing zones for every wave** | **Azure Landing Zones** (management groups, platform and application landing zones), with Bicep or Terraform accelerators and **Azure Verified Modules** | Wave 0. Nothing is rehosted or built outside a landing zone. |
| **Enforcing Hold on the radar** | **Azure Policy**, with the deny effect on resource types that are not allowed and **exemptions** for existing, listed usage | New MySQL servers are blocked in application landing zones. The two existing ones are excused, with an end date that matches their retirement wave. |
| **Inventory of engines** | **Azure Resource Graph** (KQL across subscriptions) and tags | Counts database resources by type each month for the radar's "variety" number. |
| **Golden paths: templates** | **Azure Developer CLI (azd)** templates (`azd init`, `azd up`), **GitHub template repositories**, reusable workflows in GitHub Actions, and **Azure Pipelines** templates | The service golden path is a template repo plus an azd-compatible structure and Bicep modules. |
| **Golden paths: environments** | **Azure Deployment Environments** (environment definitions in catalogues, managed by a dev centre) and **Microsoft Dev Box** for developer computers (**check the current docs** for features and names) | On the radar at Assess: test environments that teams create themselves, follow policy and expire automatically. |
| **Developer portal** | **Backstage**, the CNCF open-source developer portal framework first made at Spotify, self-hosted or as a paid hosted product (**check vendors' current offerings**) | At Assess. The Chapter 4 method applies: build, buy or rent the portal. |
| **Roadmaps and planning** | **Azure Boards** Delivery Plans, or **GitHub Projects** roadmap views | The now, next and later roadmap is a GitHub Project with an outcome field and a dependency link field. |
| **Portfolio and TIME** | EA repository tools such as **SAP LeanIX** or **Ardoq**, which offer views of the application portfolio, lifecycle and technology risk (**features vary by edition**) | The \~120 applications, their TIME scores, R decisions and radar technologies, kept in one place. |
| **Cost of variety** | **Cost Management**, with tags such as `radar-ring` and `wave`, and FinOps hubs | Shows what Hold technologies cost per month: Seema's favourite slide in [Chapter 6](#ea-finops). |

Two code pieces that the platform team really uses.

**Count database engines across all subscriptions** (Azure Resource Graph):

```kusto
resources
| where type in~ (
    'microsoft.sql/servers/databases',
    'microsoft.sql/managedinstances',
    'microsoft.dbforpostgresql/flexibleservers',
    'microsoft.dbformysql/flexibleservers',
    'microsoft.documentdb/databaseaccounts',
    'microsoft.cache/redis')
| summarize instances = count() by type
| order by instances desc
// Databases on VMs and external SaaS (e.g. Atlas) won't appear here:
// tag VMs with db-engine=<name> and reconcile SaaS from finance records.
```

**Deny new resources of Hold types** (Azure Policy rule; assign it at the application landing-zone management group, and excuse the listed existing resources with an end date):

```json
{
  "mode": "All",
  "policyRule": {
    "if": {
      "field": "type",
      "in": [
        "Microsoft.DBforMySQL/flexibleServers"
      ]
    },
    "then": {
      "effect": "deny"
    }
  }
}
```

> **Watch out!** Using policy to enforce the radar is powerful and easy to overdo. Deny **only** closed roads, such as Hold data stores and resources outside approved regions. For everything else, use the audit effect and dashboards. If you deny every technology that is not Adopt, the radar becomes a cage, and the Trial and Assess rings mean nothing.

> 🔗 **Deep dive:** You need to choose where services run: Container Apps, AKS, Functions or App Service. You may also need to move between them later. See [Services · Ch 8 · The decision tree](#services-compute/h-the-decision-tree) and [Services · Ch 8 · Migration paths between platforms](#services-compute/h-migration-paths-between-platforms). Agents can help you move a .NET Framework system bit by bit to modern .NET. See [Agentic SDLC · Ch 13 · Step 3: strangler-fig modernisation](#agentic-legacy/h-step-3-strangler-fig-modernisation-from-net-framework-4-8-to-modern-net).

## War stories

Three companies had three good ideas. Look for the moment when each one went wrong.

> [!IMPORTANT]
> Fund the removal of old technology. Putting it on Hold does not take it out of production.

> **War story: the radar museum.** A retailer published a beautiful internal radar and moved 40 technologies to Hold in its first year. Nobody paid to remove them. Three years later, all 40 were still in production. People saw the radar as decoration, and teams treated Hold as "old but fine". It took a new CTO to fix it. Every Hold item got a list of use and an end date, retiring got 15% of capacity, and the quarterly radar note started with "retired". NexaCorp took the lesson straight from this. **A Hold item without a paid way out is just an opinion.**

> **War story: the golden cage.** A bank's platform team built one compulsory deployment platform. Every service had to use it, with no exceptions. Changing a template needed a change request and a six-week wait. Within a year, teams were quietly copying the templates and editing them by hand. That was worse than having no platform at all. Then the platform team appointed a product manager and published a roadmap. It also accepted pull requests to the templates. It started to measure how many teams *chose* to use it. After that, things improved. Ritu has this story pinned above her desk.

> **War story: the rehost that never ended.** An insurer wanted to leave a data centre. It lifted and shifted 300 VMs to the cloud. The plan was "optimise later". Three years on, most VMs were still too big and ran all day and night. The patching work was the same as before. The cloud bill was higher than the cost of the old data centre. The follow-on waves were never paid for, because "the migration was finished". NexaCorp's plan puts the rearchitect wave for LedgerOne in the *same* document as the rehost. It has dates and capacity. That is also why Seema signed it.

## Interview corner

"Our strategy was Kubernetes," a candidate says. "And what was the problem?" the interviewer asks. It gets very quiet. So start each answer with the problem, not with the tool.

These questions are covered more fully, with model answers, in [Interview bank · Tier 2, FinOps, build vs buy, strategy and modernisation](#ea-interview-tier2).

**Q1. What is a technology strategy, and how is it different from a roadmap?**

A strategy is a set of choices that answers a diagnosed problem. In Rumelt's words, it is a diagnosis, a guiding policy and coherent actions, and it says what you will stop doing. A roadmap is the ordered plan that carries out those actions over time.

A roadmap without a strategy is just a list. A strategy without a roadmap is just a wish. At NexaCorp, the strategy is "concentrate on the core by paving a small road and reducing variety in funded waves".

The roadmap is the now, next and later outcomes that do that.

**Q2. How would you run a tech radar so teams trust it rather than resent it?**

I use clear rings (Adopt, Trial, Assess, Hold) and a light, open process. Anyone can propose a blip by pull request. A group of senior engineers, whose members change over time, reviews it. The radar is released every quarter with a "what changed and why" note.

Adopt needs the platform team to pave it. Hold needs a list of use, an end date and paid capacity. Teams may go off-road with an ADR, and they pay for the variety they choose. I measure success by the number of engines in production going down, not by the number of blips.

**Q3. You inherit 30 databases on 8 engines. What do you do in your first 90 days?**

- List them with Resource Graph and finance records, and sort them by how sensitive the data is.
- Fix any personal data outside managed landing zones immediately.
- Publish a radar with three or four default data stores, created by a golden path so they are the easiest choice.
- Put the rest on Hold, each with a list of use and a wave.
- Run TIME on the applications that use them.
- Start with Eliminate and Retire for quick, cheap successes.
- Pay for the remaining consolidation from a protected share of capacity.
- Report the engine count every quarter.

**Q4. How do you choose between rehost, replatform, refactor and rearchitect?**

- **Rehost** when there is a hard deadline and the system must keep working without changes.
- **Replatform** when the platform is the problem, for example databases you manage yourself that could be managed services.
- **Refactor** when the design can meet future demand but the code is hard to change.
- **Rearchitect** when it cannot meet the next few years of demand, using a strangler fig, never all at once.

Retire, retain and replace come first in the decision. Often the right answer is a sequence, as with LedgerOne: rehost to meet the colocation deadline, then rearchitect with paid capacity in the same plan.

**Q5. Executives don't believe the roadmap. How do you fix that?**

- Rewrite items as outcomes with measures.
- Use now, next and later, with dates only for promised work.
- Map dependencies across roadmaps, including the data and platform roadmaps.
- Check the demand against the available capacity *before* promising, and show the trade-offs you made, such as an item moved to "next".
- Review every quarter, and report what was delivered, what moved and why.

People start to trust you when they see you say no to some things and then deliver the rest.

## Check your understanding

1. What are the three parts of Rumelt's kernel, and which one does a list of 60 approved technologies lack?

<details><summary>Answer</summary>

Diagnosis, guiding policy and coherent actions. A list of approved technologies has no diagnosis and no guiding policy. So it rules nothing out and changes nothing.

</details>

2. What must be true before a technology moves to Adopt on NexaCorp's radar, and before one moves to Hold?

<details><summary>Answer</summary>

Adopt needs the platform team to pave it, because Adopt means supported. Hold needs a list of where it is used, an end date tied to a wave and paid capacity. Without these, Hold becomes a museum.

</details>

3. An application has high business value and low technical fitness. Which TIME box, and what happens next?

<details><summary>Answer</summary>

Migrate. Then choose how with the 7 Rs, often a sequence, as with LedgerOne: rehost to meet the colocation deadline, then rearchitect with a strangler fig.

</details>

4. The wave plan needs 61 engineer-equivalents in a quarter and the modernisation bucket holds 48. What do you do?

<details><summary>Answer</summary>

Show the gap before you promise. Use the dependency map to find items that are not on the critical path and move one back (NexaCorp moved the broker portal). Or record a clear, approved loan or extra capacity. Never quietly promise all 61.

</details>

5. Why does an outcome-style roadmap item survive a three-week incident better than a feature-style one?

<details><summary>Answer</summary>

The outcome can still be met with a smaller or cheaper scope, but a feature item is simply late. Outcomes give teams room to find another way to the same result.

</details>

## Key takeaways

- **Strategy is choice.** Diagnosis, guiding policy and coherent actions, on one page, with a clear "stop doing" list.
- **Paved road, not a cage.** Make defaults the easiest path, allow off-road with an ADR, and close only the dangerous roads.
- **A radar needs a way in and a paid way out.** Adopt needs paving. Hold needs a list of use, an end wave and capacity.
- **Golden paths are how strategy reaches the keyboard.** Run the platform as a product and measure how many teams choose it.
- **TIME sorts the portfolio; the 7 Rs say how; waves say when.** Eliminate first for cheap successes, and never rewrite everything at once.
- **Rehost is a step, not the end.** Pay for the follow-on wave in the same plan.
- **Roadmaps promise outcomes, not features.** Use now, next and later, and promise only after checking dependencies and capacity.
- **Protect modernisation capacity.** Loans must be clear, time-limited and paid back, or the strategy quietly stops.

## Next steps

- [Chapter 6 · FinOps and cloud economics on Azure](#ea-finops)
- [Interview bank · Tier 2, strategy and modernisation](#ea-interview-tier2)

## Sources

- Richard Rumelt, *Good Strategy/Bad Strategy: The Difference and Why It Matters* (2011): the kernel of diagnosis, guiding policy and coherent actions, and the signs of bad strategy.
- Thoughtworks Technology Radar (thoughtworks.com/radar), published twice a year, and the Thoughtworks "Build Your Own Radar" tool; Zalando's open-source tech radar (github.com/zalando/tech-radar).
- Gartner's TIME model (Tolerate, Invest, Migrate, Eliminate) is for application portfolio rationalisation. It is widely described in EA practice. Gartner also had the original "5 Rs" of cloud migration (around 2010). AWS made the later "6 Rs" and "7 Rs" popular (see AWS Prescriptive Guidance). Lists vary by source.
- Microsoft Learn: Cloud Adoption Framework (Strategy, Plan, Ready, Adopt, Govern, Secure, Manage) and Azure Landing Zones. Also Azure Catalyst (formerly Azure Migrate), Azure Database Migration Service and Azure Policy (effects and exemptions). Also Azure Resource Graph, Azure Developer CLI and Azure Deployment Environments. Also Microsoft Dev Box, Azure Verified Modules, and Microsoft's platform engineering guidance.
- The Open Group, The TOGAF Standard, 10th Edition (2022): ADM Phases A, E and F, and the architecture principles format.
- Matthew Skelton and Manuel Pais, *Team Topologies* (2019): platform teams, the thinnest viable platform and X-as-a-Service.
- CNCF TAG App Delivery, "Platforms White Paper" (2023) and the Platform Engineering Maturity Model; Backstage (backstage.io), a CNCF project.
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (2018), and DORA (dora.dev): delivery metrics for measuring golden-path outcomes.
- Melissa Perri, *Escaping the Build Trap* (2018): outcomes over outputs; Janna Bastow's now, next and later roadmap format (ProdPad).
- Simon Wardley, *Wardley Maps*: evolution and the timing of build, buy and rent choices behind radar placements.
- Tanya Reilly, *The Staff Engineer's Path* (2022), on technical vision and strategy documents; Will Larson, *Staff Engineer* (2021) and his essays on engineering strategy at lethain.com.
