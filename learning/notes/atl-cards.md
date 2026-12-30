---
title: The shape cards · 24 architectures, one card each
track: The Architecture Atlas
date: 2026-12-23
summary: Every shape of the Atlas on one small card. What it's good for, when to avoid it, who can run it, what it costs, and the first sign that you've outgrown it.
---

You've found two or three shapes that may fit, and now you want to compare them. This page is made for that moment. It's also the page to keep open in a design meeting.

## Learning objectives

After reading this page, you'll be able to:

- Compare 24 shapes with the same seven marks, and know what the marks can't tell you.
- Say for each shape when it fits, when to avoid it and what it costs.
- Explain the difference between shapes that people often mix up.
- Combine shapes on purpose, and notice pairs that fight.

## In short

Here's how to use this page. Don't read it from top to bottom.

1. Know your forces first: people, load, rules, network and money. [Chapter 1](#atl-c01) shows you how.
2. Look at the marks table, and choose two or three candidates.
3. Read their cards. Start with "avoid it when", because it removes candidates fastest.
4. Look up the pair in "Shapes that people mix up".
5. Go to the chapter of the shape that's left.

Each card has the same rows. **Nearest neighbours** are the shapes that you should compare it with before you decide.

> **Related tracks:** [The map of the Atlas](#atl-story) · [Scenario bank 1](#atl-scenarios-1) · [Scenario bank 2](#atl-scenarios-2) · [Azure patterns side by side](#arch-decision-matrix)

## Words you need

These words come back on many cards.

| Word | Simple meaning |
|---|---|
| **Module** | A part inside one program, with its own data and a clear door |
| **Contract** | The promise between two parts: what you send and what you get |
| **Port and adapter** | A socket in your code, and the piece that plugs into it, such as a database |
| **Queue** | A waiting line for work. One worker takes each job |
| **Broker** | The post office for messages between programs |
| **Outbox** | A table for messages that must still be sent. It's saved together with the data |
| **Tenant** | One customer organisation that shares a system with others |
| **Sync** | Two copies of the same data exchange changes until they match |
| **Framework** | A ready-made base of code that you build on |

## The marks of all shapes

A mark goes from 1 (weak) to 5 (strong). In every column, more is better. So 5 for "low cost" means cheap. Choose a name to jump to its card.

| Shape | Simple to build | Easy to change | Easy to test | Grows with load | Stays up | Fast for the user | Low cost |
|---|---|---|---|---|---|---|---|
| [Layered monolith](#h-layered-monolith) | 5 | 2 | 3 | 2 | 2 | 3 | 5 |
| [Hexagonal or clean inside](#h-hexagonal-or-clean-inside) | 3 | 4 | 5 | – | – | – | 4 |
| [Vertical slices inside](#h-vertical-slices-inside) | 4 | 5 | 4 | – | – | – | 5 |
| [Modular monolith](#h-modular-monolith) | 4 | 4 | 4 | 2 | 2 | 4 | 5 |
| [Service-based](#h-service-based) | 3 | 3 | 4 | 3 | 4 | 3 | 4 |
| [Plug-in (microkernel)](#h-plug-in-microkernel) | 3 | 4 | 3 | 2 | 2 | 3 | 5 |
| [Pipeline](#h-pipeline) | 4 | 4 | 4 | 3 | 3 | 3 | 4 |
| [Web-queue-worker](#h-web-queue-worker) | 4 | 3 | 4 | 4 | 3 | 3 | 4 |
| [Batch and big compute](#h-batch-and-big-compute) | 3 | 3 | 3 | 5 | 3 | 5 | 3 |
| [Serverless functions](#h-serverless-functions) | 4 | 3 | 3 | 5 | 4 | 3 | 4 |
| [Microservices](#h-microservices) | 1 | 4 | 3 | 5 | 4 | 2 | 1 |
| [Event-driven](#h-event-driven) | 2 | 4 | 2 | 5 | 4 | 4 | 3 |
| [Space-based](#h-space-based) | 1 | 3 | 1 | 5 | 4 | 5 | 1 |
| [Actors](#h-actors) | 2 | 3 | 3 | 5 | 4 | 5 | 3 |
| [Cell-based](#h-cell-based) | 1 | 2 | 3 | 5 | 5 | 4 | 2 |
| [Multi-tenant, shared](#h-multi-tenant-shared) | 3 | 3 | 3 | 4 | 2 | 3 | 5 |
| [Integration hub](#h-integration-hub) | 2 | 3 | 2 | 3 | 3 | 2 | 3 |
| [Server-rendered or static front end](#h-server-rendered-or-static-front-end) | 4 | 3 | 4 | 5 | 5 | 5 | 5 |
| [Micro-frontends](#h-micro-frontends) | 1 | 4 | 2 | 4 | 4 | 2 | 1 |
| [Local-first](#h-local-first) | 2 | 2 | 2 | 4 | 5 | 5 | 4 |
| [Edge and IoT](#h-edge-and-iot) | 2 | 2 | 2 | 4 | 5 | 5 | 3 |
| [Lakehouse with one path](#h-lakehouse-with-one-path) | 3 | 3 | 3 | 5 | 4 | 3 | 3 |
| [Fixed AI workflow](#h-fixed-ai-workflow) | 3 | 4 | 4 | 4 | 3 | 3 | 3 |
| [Free AI agent](#h-free-ai-agent) | 2 | 4 | 1 | 3 | 2 | 1 | 1 |

A dash means that this shape doesn't decide it. Hexagonal and slices only sort the code *inside* a program. Load and failures depend on the program around it.

### The seven marks explained

This table says what each mark asks, and what the two ends look like.

| Mark | The question behind it | A 1 looks like | A 5 looks like |
|---|---|---|---|
| **Simple to build** | How soon does the first useful version run? | Months of groundwork first | One small team starts today |
| **Easy to change** | Does a normal change stay in one place? | Many parts change together | One place, one release |
| **Easy to test** | Can we prove that it works before release? | Only with special tests and many runs | In seconds, on one laptop |
| **Grows with load** | What happens with ten times the work? | A redesign | More copies, same design |
| **Stays up** | When a part fails, who notices? | Everybody | Few people, or nobody |
| **Fast for the user** | How long does a person wait for the result? | A minute, with a long wait at each step | Nearly no wait |
| **Low cost** | What do machines and upkeep cost for one unit of work? | A large bill, or a whole platform team | A small bill, little upkeep |

### What the marks can't tell you

> [!WARNING]
> These marks are rules of thumb of this course. They're the judgement of our team for a normal case. They aren't measurements, and nobody has tested them in a laboratory.

Keep four things in mind:

- **Never add them up.** A shape with 28 points isn't better than one with 21. Look only at the two or three marks that matter for you.
- **A 2 isn't a fault.** A layered monolith has a 2 for growth, because all its parts grow together. Several copies behind a load balancer still serve a great many people.
- **Your skill moves the mark.** A good team gets more out of a simple shape than a tired team gets out of a clever one.
- **Look for the 1s.** Microservices, space-based, cells and micro-frontends all have a 1 for "simple to build". Pay that price only for a reason that you can name.

## Cards for one application

These shapes begin with one program. The first five sort what's inside it. The last four take long or heavy work out of it.

### Layered monolith

One program, sorted by technical job: screens on top, rules in the middle, data at the bottom.

| Card | Layered monolith |
|---|---|
| **Best for** | Small systems with simple rules, such as forms over a database |
| **Avoid it when** | Most changes touch every layer |
| **Team** | 1 to 8 people, any level |
| **Hard part** | Keeping rules out of the screens and the database |
| **What it costs** | Almost nothing at the start. Later, each rule change takes a little longer |
| **You've outgrown it when** | One rule change touches three layers |
| **Nearest neighbours** | [Vertical slices](#h-vertical-slices-inside) sort by feature. A [modular monolith](#h-modular-monolith) adds walls between business areas |
| **Read more** | [Chapter 3 · One rule in four places](#atl-c03) |

### Hexagonal or clean inside

The business rules sit in the middle and know nothing about screens or databases. Everything else plugs in from outside.

```mermaid
flowchart LR
  ui["Screen<br/>or job"] --> core["Business<br/>rules"]
  db["Database<br/>adapter"] --> core
  test["Tests"] --> core
```

The arrows show who knows whom. The rules know nobody, so you can test them without a database.

| Card | Hexagonal or clean inside |
|---|---|
| **Best for** | Hard rules that change often and must be right |
| **Avoid it when** | The module only saves and shows data |
| **Team** | People who like tests and clear words |
| **Hard part** | Not adding ports that nobody needs |
| **What it costs** | More files, more names, and patience in the first weeks |
| **You've outgrown it when** | Most ports only pass data through. Then remove them |
| **Nearest neighbours** | Onion and clean architecture share the same idea: arrows point inwards. [Vertical slices](#h-vertical-slices-inside) sort by feature, and one slice can have such a core |
| **Read more** | [Chapter 3](#atl-c03), and the code in [layered, hexagonal and clean](#dp-layered-hexagonal-clean) |

### Vertical slices inside

The code is sorted by feature. One folder holds everything for one thing that a user can do.

| Card | Vertical slices inside |
|---|---|
| **Best for** | Many features that differ a lot from each other |
| **Avoid it when** | The team doesn't clean up repeated code |
| **Team** | People who can see when code needs tidying |
| **Hard part** | Seeing when two slices share a real rule |
| **What it costs** | Some repeated code, and regular tidying |
| **You've outgrown it when** | The same rule appears in a third slice. Give it one home |
| **Nearest neighbours** | A [layered monolith](#h-layered-monolith) sorts by technical job. Modules are bigger than slices: one module can hold many slices |
| **Read more** | [Chapter 3](#atl-c03) |

### Modular monolith

One program with strict inner walls. Each module owns its tables, and others may only use its door.

| Card | Modular monolith |
|---|---|
| **Best for** | One to four teams, and a business that still changes its shape |
| **Avoid it when** | Parts need different machines, or release days that fight each other |
| **Team** | 3 to 40 people who release together |
| **Hard part** | Keeping the walls when a deadline comes. A machine must guard them |
| **What it costs** | A talk before each new door, and one shared release |
| **You've outgrown it when** | Teams wait for each other's release, week after week |
| **Nearest neighbours** | A [layered monolith](#h-layered-monolith) has no walls between business areas. [Service-based](#h-service-based) turns a few modules into programs of their own |
| **Read more** | [Chapter 4 · The house with inner walls](#atl-c04) |

### Plug-in (microkernel)

A small core does the main job. Add-ons connect at fixed points, and the core works without them.

```mermaid
flowchart LR
  user["User"] --> core["Small core"]
  core --> c["Contract with<br/>time limit"]
  c --> a["Add-on A"]
  c --> b["Add-on B"]
```

The contract stands between the core and the guests. Without it, each guest is a part of the core.

| Card | Plug-in (microkernel) |
|---|---|
| **Best for** | Products where many customers need the same core and different extras |
| **Avoid it when** | One team writes all the parts, or the extras are only data |
| **Team** | A small core team that likes to write contracts, and many outside makers |
| **Hard part** | A contract that stays stable for years, and add-ons that fail |
| **What it costs** | A long promise to strangers, and a plan for each guest who doesn't answer |
| **You've outgrown it when** | Plug-ins start to need each other, in a certain order |
| **Nearest neighbours** | In a [modular monolith](#h-modular-monolith) all modules are always there. With webhooks, the maker's code runs on the maker's own server |
| **Read more** | [Chapter 5 · The plug-in that ate the shop](#atl-c05) |

### Pipeline

Data flows through small steps. Each step takes the result of the one before.

| Card | Pipeline |
|---|---|
| **Best for** | Files, documents, pictures and records with clear steps |
| **Avoid it when** | A user needs the answer in milliseconds, or steps jump back and forth |
| **Team** | 1 to 8 people |
| **Hard part** | The format between two steps. Change it, and both must change |
| **What it costs** | Space for the results between steps, and care with old formats |
| **You've outgrown it when** | Steps need to go back and ask questions |
| **Nearest neighbours** | [Web-queue-worker](#h-web-queue-worker) has one heavy job, not a chain. A workflow has a memory and may take different roads |
| **Read more** | [Chapter 6 · Nine hundred films before Friday](#atl-c06) |

### Web-queue-worker

A web app takes the order. A queue holds it. Workers do the heavy part later.

```mermaid
flowchart LR
  user["User"] --> web["Web app"]
  web --> q["Queue"]
  q --> w["Workers"]
  w --> db["Database"]
```

The user gets a quick "accepted", and looks at a progress page.

| Card | Web-queue-worker |
|---|---|
| **Best for** | A simple application with some heavy jobs |
| **Avoid it when** | Every request is short |
| **Team** | 2 to 10 people |
| **Hard part** | Jobs that run twice, and jobs of very different sizes in one line |
| **What it costs** | One queue to watch, and steps that can be repeated safely |
| **You've outgrown it when** | The web app and the worker have become two big blocks |
| **Nearest neighbours** | In an [event-driven](#h-event-driven) system, many parts hear one message. A [pipeline](#h-pipeline) has several steps in a row |
| **Read more** | [Chapter 6](#atl-c06) |

### Batch and big compute

A large pile of work runs on many machines at once. Then the machines go away.

| Card | Batch and big compute |
|---|---|
| **Best for** | Thousands of independent jobs and a deadline |
| **Avoid it when** | The parts must talk all the time, and the network between them is slow |
| **Team** | 2 to 6 people, plus somebody who watches the cost |
| **Hard part** | Cutting the work into pieces, and joining the results |
| **What it costs** | Little between runs, a lot during one. A forgotten cluster is expensive |
| **You've outgrown it when** | Joining the results takes longer than the work |
| **Nearest neighbours** | [Serverless functions](#h-serverless-functions) suit short, small pieces. A [lakehouse](#h-lakehouse-with-one-path) also runs batch jobs, but its goal is one true number |
| **Read more** | [Chapter 6](#atl-c06) |

"Fast for the user" has a 5 here because the whole pile is ready sooner. A single click isn't faster.

### Serverless functions

Small pieces of code start when something happens. The platform looks after the machines.

| Card | Serverless functions |
|---|---|
| **Best for** | Short, uneven work that starts with an event |
| **Avoid it when** | Work is long or constant, or needs memory between two calls |
| **Team** | 1 to 8 people |
| **Hard part** | Time limits, slow first starts, and finding out what happened |
| **What it costs** | You pay mostly for use. That's cheap for rare work, and can be expensive for constant work |
| **You've outgrown it when** | You build tricks to get round the limits |
| **Nearest neighbours** | [Web-queue-worker](#h-web-queue-worker) has workers that you run yourself. A serverless job runs a whole container to its end, so it suits longer work |
| **Read more** | [Chapter 6](#atl-c06), and [serverless on Azure](#arch-serverless) |

## Cards for many parts

These eight shapes serve many teams, many users or many systems. Most of them put a network between the parts, and a network can fail.

### Service-based

A few big services, often 4 to 12, each for one business area. They usually share one database.

| Card | Service-based |
|---|---|
| **Best for** | Several teams, and parts with a different load or release day |
| **Avoid it when** | You have one small team, or the services must change together each week |
| **Team** | 10 to 60 people. Each team has one or two services |
| **Hard part** | The shared database. One table change can touch several services |
| **What it costs** | Several releases, calls over a network, and rules for who owns which table |
| **You've outgrown it when** | The database is the limit, or two services always change together |
| **Nearest neighbours** | A [modular monolith](#h-modular-monolith) is one program. [Microservices](#h-microservices) are smaller, and each has its own data |
| **Read more** | [Chapter 4 · The house with inner walls](#atl-c04) |

### Microservices

Many small programs. Each has one part of the business, its own data and its own release.

| Card | Microservices |
|---|---|
| **Best for** | Several teams that must change and release without waiting for each other |
| **Avoid it when** | You have one or two teams, a new product, or borders that aren't clear yet |
| **Team** | From about four teams, with somebody who looks after the platform |
| **Hard part** | Cutting in the right place, and data that belongs to several parts |
| **What it costs** | Upkeep for each service, waiting on the network, and a platform before the first feature |
| **You've outgrown it when** | Groups of services always move together. Merge them |
| **Nearest neighbours** | [Service-based](#h-service-based) gives much of the freedom for less. SOA shares services across a whole company, and aims at re-use |
| **Read more** | [Chapter 7 · Forty services, eleven people](#atl-c07) |

### Event-driven

One part says "this has happened", and others react without being asked.

```mermaid
flowchart LR
  pay["Payments"] --> b["Broker"]
  b --> a1["Invoices"]
  b --> a2["Messages"]
  b --> a3["Reports"]
```

Payments doesn't know who listens. That's the freedom, and also the danger.

| Card | Event-driven |
|---|---|
| **Best for** | One thing happens, and many parts of the company care about it |
| **Avoid it when** | The user needs a yes or no at once, or everything is one small program |
| **Team** | Two or more teams that can find faults across services |
| **Hard part** | Seeing the whole flow, and noticing what did *not* happen |
| **What it costs** | A broker to run, repeated messages, and tracing from the first day |
| **You've outgrown it when** | Nobody can say what follows an event without searching the code |
| **Nearest neighbours** | In [web-queue-worker](#h-web-queue-worker), one worker takes each job. An [integration hub](#h-integration-hub) connects systems that you can't change |
| **Read more** | [Chapter 8 · The parcel that heard everything](#atl-c08) |

### Space-based

Several units hold the logic and the live data in memory. The database is written later.

| Card | Space-based |
|---|---|
| **Best for** | Sudden, very high load on shared live data |
| **Avoid it when** | Data must be saved before you answer, or the load is normal |
| **Team** | Experienced, with strong testing and people on call |
| **Hard part** | Copies that disagree, and memory that's lost when a machine dies |
| **What it costs** | Lots of memory, hard tests, and a written answer to "what may we lose?" |
| **You've outgrown it when** | Copying data between units costs more than the work itself |
| **Nearest neighbours** | A cache makes only reads faster. [Actors](#h-actors) give each thing one owner, so copies don't disagree |
| **Read more** | [Chapter 9 · The kite festival with a million strings](#atl-c09) |

### Actors

Many small owners. Each has its own data in memory, and works on one message at a time.

| Card | Actors |
|---|---|
| **Best for** | Millions of separate things that change often: matches, devices, carts |
| **Avoid it when** | Most work needs many things together, or long reports |
| **Team** | People who can think in messages |
| **Hard part** | One very busy actor, and actors that call each other in a circle |
| **What it costs** | A new way to think, a framework to learn, and a separate place for reports |
| **You've outgrown it when** | A few actors do most of the work. Split them |
| **Nearest neighbours** | [Space-based](#h-space-based) shares data between whole units. A database row also puts changes in order, but more slowly |
| **Read more** | [Chapter 9](#atl-c09) |

### Cell-based

Several complete, separate copies of the system. Each one serves a fixed part of the users.

```mermaid
flowchart LR
  u["All users"] --> r["Thin router"]
  r --> c1["Cell 1<br/>complete system"]
  r --> c2["Cell 2<br/>complete system"]
  r --> c3["Cell 3<br/>complete system"]
```

When cell 2 fails, the users of cells 1 and 3 don't notice. Only the router is shared, so it must stay very simple.

| Card | Cell-based |
|---|---|
| **Best for** | Very many users who must not all fail together |
| **Avoid it when** | You're small, or most actions need data from everybody |
| **Team** | A strong platform team. Releases and tests are already automatic |
| **Hard part** | Choosing the key, moving users, and questions over all cells |
| **What it costs** | A clearly bigger bill, and many of everything to look after |
| **You've outgrown it when** | One customer is bigger than a cell, or you repair cells by hand |
| **Nearest neighbours** | A stamp is also a full copy, but may still share important parts. Sharding splits only the data |
| **Read more** | [Chapter 10 · The ship with twelve rooms](#atl-c10), and [stamps and geodes](#dp-geode-stamps) |

### Multi-tenant, shared

One running system serves many customers. They share machines and database, but never see each other's data.

| Card | Multi-tenant, shared |
|---|---|
| **Best for** | Many small and middle customers who need the same product |
| **Avoid it when** | Customers must work on shared data, or each one wants a different product |
| **Team** | A product team that says no to "only for this customer" code |
| **Hard part** | Isolation in every query, fair shares, and the cost of one tenant |
| **What it costs** | One more question for each feature: "whose data is this?" And one shared risk |
| **You've outgrown it when** | One tenant needs its own rules for place, speed or law |
| **Nearest neighbours** | In a silo, each customer has a full copy. [Cells](#h-cell-based) hold many tenants each, so one fault reaches fewer of them |
| **Read more** | [Chapter 11 · The noisy neighbour upstairs](#atl-c11) |

### Integration hub

A thin layer between systems of different ages and owners. It has contracts, translators and one place to see the traffic.

| Card | Integration hub |
|---|---|
| **Best for** | Many systems from different owners that share a few important things |
| **Avoid it when** | One team owns all the parts, or there are only a handful of links |
| **Team** | A small platform team, plus one owner in each system team |
| **Hard part** | Keeping business rules out of the hub |
| **What it costs** | A team that wakes up when the middle breaks, and one more stop for each message |
| **You've outgrown it when** | Every small change waits for the hub team. Split it by business area |
| **Nearest neighbours** | Direct links are fine for a few systems. An [event-driven](#h-event-driven) design fits when you own the services on both sides |
| **Read more** | [Chapter 12 · Eighty systems, one Friday](#atl-c12) |

## Cards for shapes close to the user

These four shapes decide what happens on the screen, on the phone or in the machine.

### Server-rendered or static front end

The server sends a finished page. A little script is added only where it's needed.

| Card | Server-rendered or static front end |
|---|---|
| **Best for** | Pages that people read, search and leave |
| **Avoid it when** | People work in one screen for hours, or without a network |
| **Team** | Any size, also one person |
| **Hard part** | Fresh data when many stored copies exist |
| **What it costs** | A new page for many clicks, and rules for old copies |
| **You've outgrown it when** | Every small click needs a whole new page. Turn that one page into an app |
| **Nearest neighbours** | A single-page app builds its screens in the browser, and suits daily work tools. Islands add small live parts to a finished page |
| **Read more** | [Chapter 13 · The page that woke up slowly](#atl-c13) |

### Micro-frontends

Several teams each ship their own part of one screen.

| Card | Micro-frontends |
|---|---|
| **Best for** | Very large products with many teams that must release alone |
| **Avoid it when** | You have fewer than about five front-end teams |
| **Team** | Many teams, plus one group for the shared parts |
| **Hard part** | Keeping the page light, and looking like one product |
| **What it costs** | The user's time, if each part brings its own framework. And a team for the whole |
| **You've outgrown it when** | Users wait for frameworks that they already have. Bring parts together again |
| **Nearest neighbours** | One front end with modules gives clear owners and one release. Whole pages for each team are simpler than pieces of one page |
| **Read more** | [Chapter 13](#atl-c13), and [micro-frontends in Angular](#ng-micro-frontends) |

### Local-first

The device holds the real working copy. Sync happens in the background.

| Card | Local-first |
|---|---|
| **Best for** | Work without a safe network, and tools that must react at once |
| **Avoid it when** | Two people must never both get the same thing, such as a seat or money |
| **Team** | A steady team that will look after the sync rules for years |
| **Hard part** | Conflicts, deletes, and old versions of the app |
| **What it costs** | Clearly more work to build and test, and copies that you can't call back |
| **You've outgrown it when** | Most rules need one central decision before people can go on |
| **Nearest neighbours** | In offline-first, the server still decides, and the device keeps its changes until it can send them. [Edge](#h-edge-and-iot) is for machines, not for people |
| **Read more** | [Chapter 14 · No signal in the valley](#atl-c14) |

### Edge and IoT

Small computers near the real thing decide fast. The cloud sees everything and decides slowly.

```mermaid
flowchart LR
  m["Machine and<br/>sensors"] <--> e["Edge box<br/>decides in seconds"]
  e -- "readings, later" --> c["Cloud"]
  c -- "targets, updates" --> e
```

The line between the box and the cloud may break. The machine goes on.

| Card | Edge and IoT |
|---|---|
| **Best for** | Machines, vehicles and buildings where the network can fail |
| **Avoid it when** | A person reads the number tomorrow, and nothing moves by itself |
| **Team** | People who know software, and people who can open the box |
| **Hard part** | You own thousands of computers that you can't touch |
| **What it costs** | Hardware, visits, careful updates, and keys for each device |
| **You've outgrown it when** | Sites need to work with each other while the cloud is away |
| **Nearest neighbours** | A thin device only sends numbers. [Local-first](#h-local-first) has a person at the edge, and people have conflicts |
| **Read more** | [Chapter 15 · The milk that phoned home](#atl-c15) |

## Cards for data

This shape answers questions with numbers. Here the main risk is a number that looks right and isn't.

### Lakehouse with one path

Cheap file storage with real tables on top. Each number is made by one rule, for new and old data.

```mermaid
flowchart LR
  s["Sources"] --> r["Raw copy"]
  r --> c["Clean tables"]
  c --> n["One rule for<br/>each number"]
  n --> d["All reports"]
```

Old days and new days run through the same code.

| Card | Lakehouse with one path |
|---|---|
| **Best for** | Many questions about the same facts, a long history, reports and machine learning together |
| **Avoid it when** | Your data fits in one database, and a few reports are enough |
| **Team** | At least a few people who like SQL, tests and tidy names |
| **Hard part** | Agreeing on what a word means, and who owns it |
| **What it costs** | Care for the tables, computing time for each run, and numbers that are minutes old |
| **You've outgrown it when** | Many departments wait in one queue for one data team |
| **Nearest neighbours** | A warehouse holds clean tables only. A lake holds files without firm tables. Data mesh is a way to share ownership, not a kind of storage |
| **Read more** | [Chapter 16 · Two truths about Tuesday](#atl-c16) |

## Cards for AI

These two shapes answer in words, and one of them also acts. The main question is who decides the next step: your code or the model.

### Fixed AI workflow

Ordinary code decides the steps. Models do some of them, such as reading a messy question.

```mermaid
flowchart LR
  q["Question"] --> m["Small model<br/>reads it"]
  m --> r["Rules and<br/>data decide"]
  r --> w["Model writes<br/>the answer"]
  w --> c["Code checks"]
```

The path is the same each time. The words may differ, but the facts don't.

| Card | Fixed AI workflow |
|---|---|
| **Best for** | Known steps with messy language in and out |
| **Avoid it when** | A form and a rule are enough |
| **Team** | Product engineers with a test habit |
| **Hard part** | Writing down the rules that live in people's heads |
| **What it costs** | A few model calls for each task, a test set, and an owner for each rule |
| **You've outgrown it when** | New branches appear every week |
| **Nearest neighbours** | RAG (search first, then answer) is a small workflow with two steps. A router picks one of several fixed paths. A [free agent](#h-free-ai-agent) makes its own path |
| **Read more** | [Chapter 17 · Nine agents for one letter](#atl-c17) |

### Free AI agent

A model decides the next step, again and again, with tools. It stops when it thinks that the job is done.

| Card | Free AI agent |
|---|---|
| **Best for** | Tasks where the next step depends on what you've just found |
| **Avoid it when** | The steps are known, or a wrong action is expensive |
| **Team** | Product engineers with a test habit, plus time for evaluation and limits |
| **Hard part** | Knowing why it did what it did |
| **What it costs** | Many model calls, long waits, and a different path each time |
| **You've outgrown it when** | You've added so many limits that the path is fixed now. Write it as code |
| **Nearest neighbours** | A [fixed workflow](#h-fixed-ai-workflow) is cheaper and easier to test. Several agents help only when the parts are truly separate |
| **Read more** | [Chapter 17](#atl-c17), and [smart agents and workflows](#azure-agents) |

## Shapes that people mix up

These shapes sound alike in a meeting. For each group, one question makes the difference.

### Modular monolith, service-based or microservices

Ask, "Who has to wait for whom?"

| | Modular monolith | Service-based | Microservices |
|---|---|---|---|
| **Programs** | One | A few big ones | Many small ones |
| **Data** | One database, an area for each module | Usually one database, shared with rules | Each service has its own |
| **Release** | All together | Mostly alone. Table changes need care | Each one alone |
| **Choose it when** | A few teams can share a release day | Some parts need their own load or day | Four or more teams wait for each other |

You can walk this road in both directions, one part at a time. If your services must always go out together, you have a **distributed monolith**. It has the costs of both and the freedom of neither.

### Cells, stamps or multi-tenant

Ask, "What do two customers share?"

| Shape | What they share | The main reason |
|---|---|---|
| **Multi-tenant** | The running system, with limits for each tenant | Low cost for many small customers |
| **Stamp** | The template, and sometimes a few common parts | Growth, a country, or a contract |
| **Cell** | The plan and a thin router, and nothing else that can stop them | A fault stays small |

They fit together well: many tenants live in each cell. Microsoft's pattern page lists "cell" as another name for a stamp. So ask what's shared, and don't rely on the word.

### Queue, events or pipeline

Ask, "What does the message say?"

| Shape | The message says | Who gets it |
|---|---|---|
| **Web-queue-worker** | "Please do this job" | One worker |
| **Event-driven** | "This has happened" | Everybody who's interested, or nobody |
| **Pipeline** | "Here's my result, go on" | The next step |

An event called "PleaseSendInvoice" is really a job with the wrong name. Send it to one receiver, and check that it's done.

### Lambda, kappa or lakehouse

Ask, "How many times is the rule written?"

| Shape | How it works | Watch out for |
|---|---|---|
| **Lambda** | A slow, exact path and a fast, rough path, joined at the end | The same rule in two places |
| **Kappa** | One stream path. For old data, you play the log again | A long log, and people who know streams |
| **Lakehouse** | Files with safe tables. It says where data lives, not how it flows | Two rules for one number are still possible |

So these aren't three answers to one question. A lakehouse can be fed by batch, by a stream or by both. The Atlas card adds the important part: *one path*.

### AI workflow or AI agent

Ask, "Who chooses the next step?"

- **Workflow:** your code chooses. You can draw the path before the work begins.
- **Agent:** the model chooses. You see the path only afterwards.

If an agent takes the same five steps nearly every time, write them down as code. If a workflow gets a new branch each week, give this one open part to an agent.

### Edge or local-first

Ask, "Who works out there when the network is gone?"

- **Edge:** a machine. It must decide in seconds, and nobody stands beside it.
- **Local-first:** a person. Two people can change the same thing, so you need rules for conflicts.

Both need an outbox, true times on each record, and a plan for old versions.

### Space-based, actors or a cache

Ask, "Do people read the same thing, or change it?"

- **They read it:** a cache in front of the database is enough. Try this first.
- **They change separate things:** give each thing its own actor.
- **They change shared things, in a sudden rush:** then space-based may be worth its price.

### Layers, slices or a hexagonal core

Ask this for each module, and not once for the whole system: "How hard are the rules?"

- **Hardly any rules:** layers, or even one plain function for each request.
- **Many features that share little:** slices.
- **Hard rules that cost money when they're wrong:** a hexagonal core.

## Shapes that work well together

Real systems nearly always mix shapes. One shape is the house, and the others are rooms in it. This table shows mixes that often work.

| Together | Why it works | Take care of |
|---|---|---|
| Modular monolith + hexagonal core + slices | Walls outside, and the right inside for each module | One style for all modules is a trap |
| Modular monolith + web-queue-worker | The program stays simple, and heavy jobs leave the click | Save the order and the message together, with an [outbox](#messaging-outbox) |
| Web-queue-worker + pipeline | Each small step can be repeated alone | Give big jobs their own line |
| Service-based + event-driven | Ask when you need an answer now, tell when others only want to know | One owner for each journey that must reach its end |
| Actors + queue + database | Quick answers from memory, results saved behind | Write down what may be lost |
| Multi-tenant + cells | Low cost inside a cell, small damage outside | Customers who are bigger than a cell |
| Server-rendered pages + one single-page app | Readers get speed, daily users get comfort | A clear border between the two |
| Edge + event-driven + lakehouse | The box decides, the cloud reacts, the tables remember | True times, and late data |
| Integration hub + moving part by part | The old system gets a clean door while you replace it | An end date for the old parts. See [Chapter 18](#atl-c18) |
| Fixed AI workflow + one agent | Known cases are cheap, and strange ones get help | Firm limits, and a person at the end |

In [Chapter 19](#atl-c19), one system uses seven shapes at once.

### Pairs that fight each other

These mixes look clever and hurt later:

- **Microservices and one shared set of tables.** Each table change needs all teams, so the freedom is gone.
- **Micro-frontends and one small team.** You pay for borders between people who sit at the same desk.
- **Local-first and the last free seat.** Two phones without a network can both sell it.
- **An integration hub and business rules.** The rules disappear into the pipe, and every change waits for one team.
- **A free agent and the right to pay money.** Let it propose. Let a rule or a person decide.
- **Space-based and "nothing may be lost".** Memory can disappear before it's saved.

## A short checklist to print

Take this list into the meeting. If you can't tick a line, you've found the next thing to do.

- [ ] We've written our three most important wishes with a number, and we know which one is first.
- [ ] We've asked if we can buy it, or live without it.
- [ ] We know how many teams will change it, and who gets up at night.
- [ ] We know the busiest hour, not only the average day.
- [ ] We know the biggest job, not only the normal one.
- [ ] We've named what must go on when the network is gone.
- [ ] We've compared at least two shapes, and one of them is a plain one.
- [ ] Each piece of data has one owner.
- [ ] For each shape, we can say what it costs.
- [ ] We've tried the most dangerous part in a small test.
- [ ] The decision is on one page, with its reasons. See [decision records](#ea-adr-rfc).
- [ ] We've written the sign, with a number, that tells us to look again.

## Key takeaways

- Marks help you to choose candidates. They don't choose for you.
- Read "avoid it when" and "what it costs" before "best for".
- Each shape is good at something, and each one sends a bill.
- For many systems, one application with good inner walls is enough for a long time.
- Mix shapes on purpose. Use the costly one only where the pain is.
- Outgrowing a shape isn't a failure. Not noticing it is.

## What next?

- Choose for yourself in [Scenario bank 1](#atl-scenarios-1) and [Scenario bank 2](#atl-scenarios-2).
- Learn the whole method in [Chapter 19 · The morning of six clients](#atl-c19).
- Go back to [the map of the Atlas](#atl-story).

Two questions for your team:

1. Which card describes our system today, and which one describes what we say in meetings?
2. Which "you've outgrown it" line did we feel last month?

## Sources

The marks are our own judgement. These pages stand behind the descriptions, and each chapter lists more.

- Azure Architecture Center, architecture styles: https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/
- Web-queue-worker style: https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/web-queue-worker
- Big compute style: https://learn.microsoft.com/azure/architecture/guide/architecture-styles/big-compute
- Richards and Ford, Fundamentals of Software Architecture, 2nd edition: https://nealford.com/books/SAF2e.html
- Alistair Cockburn, Hexagonal architecture: https://alistair.cockburn.us/hexagonal-architecture/
- Jimmy Bogard, Vertical slice architecture: https://www.jimmybogard.com/vertical-slice-architecture/
- Martin Fowler, MonolithFirst: https://martinfowler.com/bliki/MonolithFirst.html
- Martin Fowler, What do you mean by "Event-Driven"?: https://martinfowler.com/articles/201701-event-driven.html
- GigaSpaces, Space-based architecture: https://docs.gigaspaces.com/16.3/overview/space-based-architecture.html
- Microsoft, Orleans overview (virtual actors): https://learn.microsoft.com/en-us/dotnet/orleans/overview
- AWS, What is a cell-based architecture: https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/what-is-a-cell-based-architecture.html
- Microsoft, Deployment Stamps pattern: https://learn.microsoft.com/azure/architecture/patterns/deployment-stamp
- Microsoft, Tenancy models: https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/tenancy-models
- IBM, What is enterprise application integration: https://www.ibm.com/think/topics/enterprise-application-integration
- web.dev, Rendering on the Web: https://web.dev/articles/rendering-on-the-web
- Cam Jackson, Micro Frontends: https://martinfowler.com/articles/micro-frontends.html
- Ink & Switch, Local-first software: https://www.inkandswitch.com/essay/local-first/
- Microsoft Learn, IoT Edge offline capabilities: https://learn.microsoft.com/azure/iot-edge/offline-capabilities
- Jay Kreps, Questioning the Lambda Architecture: https://www.oreilly.com/radar/questioning-the-lambda-architecture/
- Data mesh principles: https://martinfowler.com/articles/data-mesh-principles.html
- Microsoft Learn, AI agent orchestration patterns: https://learn.microsoft.com/azure/architecture/ai-ml/guide/ai-agent-design-patterns
