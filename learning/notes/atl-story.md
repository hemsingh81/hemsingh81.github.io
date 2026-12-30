---
title: The Architecture Atlas · The map of all shapes
track: The Architecture Atlas
date: 2026-12-23
summary: Six people above a bicycle repair shop, nineteen chapters and twenty-four ways to build software. Use this map to find the shape that fits your problem, and the chapter that teaches it.
---

This page is your map to The Architecture Atlas. It's a course about the common ways to build software, told as nineteen small mysteries. Use it to meet the people, to learn how a chapter works, and to find the place where you want to start.

## Learning objectives

After reading this page, you'll be able to:

- Say what an architecture shape is, and why no shape is the best one.
- Find your way around the sections of a chapter.
- Go from a problem at work to one or two shapes that may help.
- Choose a reading path that fits your job and your time.
- Know which other pages on this site go deeper.

## In short

Here's the whole course at a glance. An **architecture shape** is a common way to cut software into parts and to connect them. Homes come in shapes too: a flat, a farmhouse, a tower. Each one is good for something, and none is good for everything.

The stories follow a small practice in Bhopal. In nearly every chapter, a client arrives with a problem that sounds impossible. A parcel crows. A monkey has a phone. A page needs seven rooster calls to open. The team finds the cause, chooses a shape, and writes one page in a big paper book.

This table shows what you get.

| | |
|---|---|
| **Chapters** | 19, each with one trouble to solve |
| **Shapes** | 24, from one plain program to an AI agent |
| **Every chapter has** | A mystery, an early guess, a decision for you, a drawing, a repair in two phases, five other industries, a checklist and 8 questions |
| **Practice** | One card for each shape, and 48 scenarios with closed answers |
| **Level** | Beginner to advanced. You should know roughly what a database and a web app are |

> **Related tracks:** [The shape cards](#atl-cards) · [Scenario bank 1](#atl-scenarios-1) · [Scenario bank 2](#atl-scenarios-2) · [Architecture patterns on Azure](#arch-story)

## Welcome to Naksha House

The stairs smell of rubber and chain oil. On the ground floor, somebody repairs bicycles. One floor up is Naksha House, a small architecture practice. *Naksha* means a map, or the plan of a building.

There's one long table, and six people who all ask different questions. Two things in the room are important.

**The Atlas** hangs on the wall. It's a paper book as tall as a child. After each client, the team adds one page: the shape, who it fits, and what it costs. On the first day of the course, all pages are empty.

**The "it depends" jar** stands beside it. In architecture, "it depends" is nearly always true, and nearly always useless. So whoever says it and stops there pays one rupee. If you finish the sentence, you pay nothing.

A finished sentence sounds like this: "It depends on how many teams release this. If it's one team, keep one program. If it's six teams that wait for each other, think about cutting it."

That's the skill that this course teaches. You learn to finish the sentence.

## Meet the team

The same six people work in every chapter. Each one has a job, and a habit that you'll soon recognise.

| Name | Job | How you'll recognise them |
|---|---|---|
| **Sunita** | Founder and principal architect | Answers a question with a better question. Draws with a carpenter's pencil |
| **Rohan** | Junior architect | Falls in love with a new architecture every Monday. Pays the jar most often |
| **Suresh** | Delivery and operations lead | Asks of each box, "Who wakes up when this one breaks?" Repairs an old radio |
| **Nisha** | Data and integration architect | Puts a name tag on every piece of data: "Who owns you?" |
| **Manoj** | Performance and cost engineer | Writes a price on every box and every arrow |
| **Shweta** | Quality and security architect | Asks, "How will we know?" Turns each wish into a test with a number |

The clients are just as different. You'll meet a chief librarian, a puppet film producer, the CIO of a bank, a forest officer with warm socks, and a department secretary with golden scissors.

## How a chapter works

All chapters use the same headings. This table tells you what each part gives you.

| Section | What you get |
|---|---|
| **In short** | The whole chapter in plain words, and a card of the shape. The ending stays closed until you open it |
| **1 · The client at the door** | The people, the numbers, and wishes that can be measured. Then you make a guess |
| **2 · The shape, drawn slowly** | The architecture itself: its parts, its rules and its relatives |
| **3 · The day it went wrong** | The trouble, the emergency chat, and a decision for you |
| **4 · Finding the cause** | Logs, queries and numbers, and one clue that looks true and isn't |
| **5 · The better shape** | Phase A stops the pain today. Phase B changes the shape. You also see what got worse |
| **6 · Same shape, five other places** | The shape in five other industries. In one of them, it's the wrong choice |
| **7 · A new page in the Atlas** | The last scene, the jar, and the page that the team writes |
| **The learning part** | Signs for and against, a checklist, a decision record to copy, interview help and a quiz |

Three things on the page react to you:

- **Your guess.** At the end of section 1, you choose what you think is wrong. When the team finds the cause, the page tells you if you were right.
- **You decide.** In section 3, you get three choices. Click one, and you'll see at once if it was a good one. The page counts your right decisions.
- **Story only.** This button at the top of a chapter shows the scene, the trouble, your decision, the cause, the first repair and the lesson. The rest stays one click away.

Don't skip the guess. A wrong one is useful too, because you'll remember the real cause much longer.

## How to use this course

A full chapter takes about half an hour of reading. **Story only** takes about ten minutes. Here are four good ways to use them.

### Alone, one chapter at a time

1. Read sections 1 to 3. Make your guess and your decision before you read on.
2. Read sections 4 and 5. Ask yourself, "Would I have found this?"
3. Choose two of the five other places in section 6, the ones closest to your work.
4. Do the first two lines of the checklist with your own system.

Two chapters a week is a good speed.

### With your team, in one hour

1. Before the meeting, everybody reads the chapter up to "You decide", and no further.
2. Collect the decisions on paper. The person with the rarest answer speaks first.
3. Open the ending together. Talk about the cause for ten minutes, without blame.
4. Spend the last half hour on one question: "Where do we have this?"

### Before an interview

Read [Chapter 1](#atl-c01) for the questions, and [Chapter 19](#atl-c19) for the whole method. Then take the interview section and the quiz of each chapter. Practise with one scenario a day, aloud and with a clock. For the 45 minutes themselves, use the [interview framework](#sd-interview-framework).

### In ten minutes a day

Switch on **Story only** and read one chapter a day. That's nineteen days. On the days after that, take one [shape card](#atl-cards) or one scenario with your morning tea.

## All chapters, one by one

Open any chapter from these tables. Each client tells you what went wrong, in their own words.

> [!NOTE]
> The third column gives away the cause, so it's closed. Open a line when you've read the chapter.

### Part 1 · Think before you draw

These two chapters come before all shapes. They teach you to ask, and to draw.

| Chapter | The client tells you | What really happened | You learn |
|---|---|---|---|
| [1 · The jar of it depends](#atl-c01) | **Pustak Setu**, 62 city libraries. "Our site is fast and never down. But new opening hours need three weeks." | The wishes had no numbers, and nobody had ranked them. The last supplier had to guess, and built for a million people | Wishes with numbers, trade-offs, decision records |
| [2 · The drawing nobody could read](#atl-c02) | **Safed Laundry**, 140 shops. "At two in the morning I followed our drawing, and restarted the wrong box." | One drawing tried to answer every question. It belonged to nobody and lived far from the code, so nobody saw that it was out of date | Small drawings, each with one question and one owner |

### Part 2 · One application

One application is enough for a great many products. These four chapters show how to keep it healthy.

| Chapter | The client tells you | What really happened | You learn |
|---|---|---|---|
| [3 · One rule in four places](#atl-c03) | **Vidya Loans**, student loans. "The same student, the same day, and two different late fees." | The rule for the fee lived in every layer. One of the four copies was forgotten | Layered, hexagonal or clean, vertical slices |
| [4 · The house with inner walls](#atl-c04) | **Kirana Cart**, software for grocers. "We changed discounts, and then the shops couldn't order milk." | The modules read each other's tables, so nobody could see who depended on a change | Modular monolith, service-based |
| [5 · The plug-in that ate the shop](#atl-c05) | **Ganak**, billing software. "Three days before the festival, every bill in one state froze." | Add-ons ran inside the core with no contract and no time limit. One of them waited for a server that was gone | Plug-in (microkernel) |
| [6 · Nine hundred films before Friday](#atl-c06) | **Kathputli Studio**, puppet films. "Ten machines work all day, and no film comes out." | Tiny jobs and a giant job shared one line, and no step could be repeated alone | Pipeline, web-queue-worker, batch and big compute, serverless functions |

### Part 3 · Many parts

Here one program isn't enough, or somebody thinks so. Each of these shapes buys something, and each sends a bill.

| Chapter | The client tells you | What really happened | You learn |
|---|---|---|---|
| [7 · Forty services, eleven people](#atl-c07) | **Musafir Stays**, hotel booking. "One small new fee needs six releases on the same evening." | The services were cut by technical layer, not by part of the business. So each change crossed many of them | Microservices, and the way back |
| [8 · The parcel that heard everything](#atl-c08) | **Dak Express**, parcels. "All my screens are green. But one customer got 14 messages, and nobody has fetched his parcel." | Nobody owned the whole journey. With only events, a missing step makes no noise | Event-driven |
| [9 · The kite festival with a million strings](#atl-c09) | **Patang Live**, an online game. "On our biggest evening, the whole game stopped. We bought a much bigger machine, and it hardly helped." | Every small move went through one shared place in the database. The problem was waiting, not power | Space-based, actors |
| [10 · The ship with twelve rooms](#atl-c10) | **Tring Pay**, speaker boxes in 800,000 shops. "I have two of everything. And every box in the country went silent." | All copies shared the same settings, so one bad file reached everybody. A copy repeats the mistake | Cell-based, stamps |
| [11 · The noisy neighbour upstairs](#atl-c11) | **Vetan**, payroll for 2,300 schools. "A school with twelve teachers waited almost two hours for twelve payslips." | All customers shared everything, and nobody had a limit. One big customer filled the line for all | Multi-tenant, shared |
| [12 · Eighty systems, one Friday](#atl-c12) | **Gramin Sahakari Bank**. "We gave one field a new name. On salary day, 23 other systems stopped." | The other systems knew the inside of the first one, and nobody had a list of them | Integration hub |

### Part 4 · Close to the user

These three chapters leave the data centre. They go to a market at sunrise, a forest and a village.

| Chapter | The client tells you | What really happened | You learn |
|---|---|---|---|
| [13 · The page that woke up slowly](#atl-c13) | **Mandi Bhav**, prices for farmers. "Our new page won a prize. Since then, farmers phone us again." | A cheap phone had to download and run a lot of script before it could show one price | Server-rendered or static front end, micro-frontends |
| [14 · No signal in the valley](#atl-c14) | **Van Rakshak**, a tree count. "Two guards counted sixty trees together. In the evening, their phones agreed on thirty." | The app sent the whole plot as one piece. The last phone to arrive replaced the other one's work | Local-first |
| [15 · The milk that phoned home](#atl-c15) | **Doodh Dhara**, village milk chillers. "The machines were healthy, and there was power. The milk turned sour anyway." | The cloud decided when to cool. The network was cut, so nobody decided | Edge and IoT |

### Part 5 · Data

Here the question isn't only "does it run?" It's also "can I believe the number?"

| Chapter | The client tells you | What really happened | You learn |
|---|---|---|---|
| [16 · Two truths about Tuesday](#atl-c16) | **Bazaar Bharat**, 380 shops. "How much did we sell on Tuesday? We have two screens, and two answers." | The rule for "net sales" was written twice, in a live path and in a night path. The two copies grew apart | Lakehouse with one path |

### Part 6 · AI

One chapter about software that writes its own answers. Again, the question is what holds it together.

| Chapter | The client tells you | What really happened | You learn |
|---|---|---|---|
| [17 · Nine agents for one letter](#atl-c17) | **Nagrik Mitra**, help with forms. "Nine AI agents need 70 seconds for a simple question. And each time we get another answer." | The steps of the job were known, but no part of the system held them. The agents invented them again each time | Fixed AI workflow, free AI agent |

### Part 7 · Change and choose

The last two chapters bring everything together: how to move an old system, and how to choose for a new one.

| Chapter | The client tells you | What really happened | You learn |
|---|---|---|---|
| [18 · Moving the temple stone by stone](#atl-c18) | **Chhatravritti**, a scholarship portal. "The new portal is 90% finished. It was 90% finished last year, too." | The plan had one big day. Before it, nothing could be used, and so nothing could be learned | Changing a system in small moves |
| [19 · The morning of six clients](#atl-c19) | **Naksha House** itself. "Six small clients in one morning, and Rohan must advise them alone." | He started from the solution, not from the forces. So everybody got the same shape | The whole method, and shapes that work together |

## From your problem to a shape

You don't need to read in order. Start with the pain. This drawing shows six kinds of pain, and the shapes that often help with each one.

```mermaid
flowchart TD
  q["What hurts most?"]
  p1["Changing<br/>the software"]
  p2["Waiting for<br/>other teams"]
  p3["Load, or<br/>big failures"]
  p4["Slow screens,<br/>no network"]
  p5["Numbers we<br/>can't trust"]
  p6["AI replies we<br/>can't trust"]
  s1["Layers, slices,<br/>hexagonal,<br/>modular<br/>monolith,<br/>plug-ins"]
  s2["Service-based,<br/>microservices,<br/>events, hub,<br/>micro-<br/>frontends"]
  s3["Queue, batch,<br/>pipeline,<br/>functions,<br/>actors, cells,<br/>space-based,<br/>tenants"]
  s4["Server pages,<br/>local-first,<br/>edge"]
  s5["Lakehouse"]
  s6["AI workflow,<br/>AI agent"]
  q --> p1 --> s1
  q --> p2 --> s2
  q --> p3 --> s3
  q --> p4 --> s4
  q --> p5 --> s5
  q --> p6 --> s6
```

- The drawing holds all 24 shapes. It gives you candidates, not an answer.
- Many systems have two pains. Then start with the one that costs more.
- If you can't name the pain, stop here. [Chapter 1](#atl-c01) helps you to find it.

### If this is your pain, start here

Find the sentence that you've heard this month. The last column takes you to a card with the short facts.

| What people say | Read first | Card to compare |
|---|---|---|
| "It must be fast, secure, cheap and scalable" | [Chapter 1](#atl-c01) | [The seven marks](#atl-cards/h-the-seven-marks-explained) |
| "Nobody trusts our architecture drawing" | [Chapter 2](#atl-c02) | None. It's a way of working |
| "Changing one business rule takes weeks" | [Chapter 3](#atl-c03) | [Hexagonal or clean](#atl-cards/h-hexagonal-or-clean-inside) |
| "A change here breaks something over there" | [Chapter 4](#atl-c04) | [Modular monolith](#atl-cards/h-modular-monolith) |
| "We've decided to go to microservices" | [Chapter 4](#atl-c04), then [7](#atl-c07) | [Microservices](#atl-cards/h-microservices) |
| "Our customers want to add their own parts" | [Chapter 5](#atl-c05) | [Plug-in](#atl-cards/h-plug-in-microkernel) |
| "The page times out while it's working" | [Chapter 6](#atl-c06) | [Web-queue-worker](#atl-cards/h-web-queue-worker) |
| "We have many services, and we're still slow" | [Chapter 7](#atl-c07) | [Service-based](#atl-cards/h-service-based) |
| "Customers notice our faults before we do" | [Chapter 8](#atl-c08) | [Event-driven](#atl-cards/h-event-driven) |
| "Twice a year, everybody comes at once" | [Chapter 9](#atl-c09) | [Actors](#atl-cards/h-actors) |
| "When we're down, the whole country is down" | [Chapter 10](#atl-c10) | [Cell-based](#atl-cards/h-cell-based) |
| "We sell one product to hundreds of companies" | [Chapter 11](#atl-c11) | [Multi-tenant](#atl-cards/h-multi-tenant-shared) |
| "Our systems come from twenty suppliers" | [Chapter 12](#atl-c12) | [Integration hub](#atl-cards/h-integration-hub) |
| "Our site is slow on cheap phones" | [Chapter 13](#atl-c13) | [Server-rendered](#atl-cards/h-server-rendered-or-static-front-end) |
| "People work where there's no signal" | [Chapter 14](#atl-c14) | [Local-first](#atl-cards/h-local-first) |
| "Our software moves real machines" | [Chapter 15](#atl-c15) | [Edge and IoT](#atl-cards/h-edge-and-iot) |
| "Two reports, two numbers" | [Chapter 16](#atl-c16) | [Lakehouse](#atl-cards/h-lakehouse-with-one-path) |
| "The AI is slow, costly and different each time" | [Chapter 17](#atl-c17) | [Fixed AI workflow](#atl-cards/h-fixed-ai-workflow) |
| "The big rewrite is nearly finished, again" | [Chapter 18](#atl-c18) | None. It's a way of changing |
| "We have three good ideas and can't choose" | [Chapter 19](#atl-c19) | [Shapes that people mix up](#atl-cards/h-shapes-that-people-mix-up) |

## Choose your reading path

Pick the row that sounds like you. All paths start with Chapter 1, because every shape needs its questions.

| If you are… | Read these chapters |
|---|---|
| **New to architecture** | 1 to 4 in order, then 6, 7 and 8. Read the others when you need them |
| **A developer on one product** | 1, 3, 4, 5, 6 and 13 |
| **A tech lead or architect** | 1, 2, 4, 7, 8, 10, 12, 18 and 19 |
| **Working in operations** | 1, 2, 6, 8, 10, 11 and 15 |
| **Working with data or AI** | 1, 6, 8, 12, 16 and 17 |
| **Working on web or mobile** | 1, 3, 13 and 14 |
| **Building a product that many companies buy** | 1, 4, 5, 10 and 11 |
| **A product owner or manager** | 1, 7, 11, 18 and 19, with **Story only**. You can skip the code |
| **Preparing for an interview** | 1, 4, 7, 8, 10, 16 and 19, then both scenario banks |

## Practise with cards and scenarios

Reading about shapes isn't enough. You learn to choose by choosing. Three pages help you with that:

- **[The shape cards](#atl-cards)** show what each shape is good for, what it costs, and how it differs from its neighbours. There's a short checklist to print, too.
- **[Scenario bank 1](#atl-scenarios-1)** has 24 situations from clinics, shops, banks and ministries.
- **[Scenario bank 2](#atl-scenarios-2)** has 24 more, about data, devices, games, tools and AI.

In the scenario banks, you choose first and open the answer after that. Often the best answer is dull: buy it, or keep one plain application.

## How the Atlas fits with the other tracks

The Atlas asks, "Which shape fits, and what does it cost?" Other tracks on this site answer, "How do I build it well?" So use them after you've chosen.

| Track | Go there when you want… |
|---|---|
| [Architecture patterns on Azure](#arch-story) | Patterns such as events, gateways and CQRS, step by step on Azure. Its [decision matrix](#arch-decision-matrix) compares them |
| [Design patterns](#dp-story) | The code inside and between services: [clean architecture](#dp-layered-hexagonal-clean), [modular monoliths](#dp-modular-monolith-ddd), [sagas](#dp-saga), [stamps](#dp-geode-stamps) |
| [System design](#sd-story) | Numbers and scale: [scaling](#sd-scaling), [caching](#sd-caching), [consistency](#sd-consistency), [several regions](#sd-multi-region) |
| [Services on Azure](#services-story) | How services are cut, connected and run. Start with [breaking a monolith](#services-breaking-monolith) |
| [Enterprise architecture](#ea-story) | Many teams and many systems: [decision records](#ea-adr-rfc), [build or buy](#ea-build-buy), [templates](#ea-templates) |
| [The AI Chronicles](#aic-story) | The same story form, for one AI project from the first demo to a big night |

Some of these pages also give marks to patterns. Each page has its own scale, so never compare a mark there with a mark here.

## Words you'll meet

These words come up in many chapters. Each chapter explains its own words too.

| Word | Simple meaning |
|---|---|
| **Shape, or style** | A common way to cut software into parts and connect them |
| **Force** | A fact that pushes the design one way: a number, a rule, a date, a team |
| **Trade-off** | You get more of one good thing and less of another |
| **Module** | A part inside one program, with its own data and a clear door |
| **Service** | A program that runs on its own and talks to others over a network |
| **Contract** | The written promise between two parts: what you send and what you get |
| **Event** | A short message that says "this has happened" |
| **ADR** | Architecture decision record: one page with a decision, its reasons and its price |
| **Fitness function** | An automatic check that guards one quality of the design |

## Before you begin

The course makes four promises.

1. **The stories are made up. The lessons are not.** All companies and people are invented. Real facts have a source at the end of the chapter.
2. **Every number is worked out.** Story numbers agree with each other. Don't use them as prices or limits.
3. **Each shape gets a fair hearing.** You always learn what it costs, and where a simpler shape is better. No shape is "modern" or "old".
4. **Nobody is the bad person.** The team asks, "Why did the design allow this?" It never asks, "Who did this?" Each mistake looked right on the day when it was made.

Two of the laws from Mark Richards and Neal Ford go through the whole course. Everything in software architecture is a trade-off. And *why* is more important than *how*.

**→ Start: [Chapter 1 · The jar of it depends](#atl-c01)**

## Check your understanding

**1. When does somebody at Naksha House pay one rupee?**

<details><summary>Answer</summary>

When they say "it depends" and stop there. If they name what it depends on, and what follows from it, they pay nothing.

</details>

**2. Your team has a pain, but nobody can say it in numbers. Which chapter comes first?**

<details><summary>Answer</summary>

Chapter 1. It shows how to turn a wish into a scenario with a measure, and how to rank the wishes. Without that, every shape looks right.

</details>

**3. The drawing on this page shows several shapes for your pain. What do you do next?**

<details><summary>Answer</summary>

Compare their cards. Look at "avoid it when" and "what it costs" first, because they remove candidates fastest. Then read the chapter of the shape that's left.

</details>

## Key takeaways

- A shape is a common way to cut software into parts. Each one buys something and costs something.
- Nineteen chapters teach 24 shapes and the way to choose between them.
- Make your guess and your decision before you read on. That's where the learning happens.
- Start from the pain, not from the shape that everybody talks about.
- "It depends" is a good start for a sentence, and a bad end.

## What next?

- Begin with [Chapter 1 · The jar of it depends](#atl-c01).
- Or compare all shapes in one table: [the shape cards](#atl-cards).
- Or test yourself at once: [Scenario bank 1](#atl-scenarios-1).

Two questions for your team:

1. Which sentence from the pain table did you hear last week?
2. When did you last say "it depends", and how does the sentence end?

## Sources

- Richards and Ford, Fundamentals of Software Architecture, 2nd edition, which has a chapter on the laws: https://nealford.com/books/SAF2e.html
- Azure Architecture Center, architecture styles: https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/
- Fitness functions for architecture (InfoQ): https://www.infoq.com/articles/fitness-functions-architecture/
- Each chapter lists its own sources for the facts that it uses.
