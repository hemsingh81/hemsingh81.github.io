---
title: Scenario bank 2 · Data, devices, games, tools and AI
track: The Architecture Atlas
date: 2026-12-23
summary: 24 more situations, from a biscuit factory to a board game and a coding agent. The network fails, the data grows, and the robots want to help. What do you choose?
---

The first bank was about offices and shops. This one goes to places where software meets the real world: lifts, meters, mountain villages, games and models that guess. The rules of the gym stay the same. Choose first, look later.

## Learning objectives

After reading this page, you'll be able to:

- Choose a shape for heavy data work, and tell "large" from "only sounds large".
- Decide what must run on the device, and what may wait for the cloud.
- Pick a way for many people to change one thing at the same time.
- Say when AI needs fixed steps, when it may choose its own, and when it isn't needed.
- Give a first step that costs a week, not a year.

## In short

Here's how to use this page. It works like the first bank.

1. Read the situation and look for the numbers.
2. At **Stop and choose**, pick one of the three shapes. Say your reason aloud.
3. Open the answer and compare the reasons, not only the shape.

In these fields, big words arrive early: streaming, real time, agents. So do one sum before each choice. How many per second? How old may the answer be? What still has to work when the network is gone?

Some large numbers turn small when you divide them by the 86,400 seconds of a day. Others stay large, and then the costly shape is worth its price.

> **Related tracks:** [Map of all shapes](#atl-story) · [One-page cards](#atl-cards) · [Scenario bank 1](#atl-scenarios-1) · [Numbers every designer needs](#sd-numbers)

## Words you need

These words come back in many of the answers.

| Word | Simple meaning |
|---|---|
| Stream | Data that arrives all the time, one small piece after another |
| Batch | Work that's collected and done together, for example each night |
| Edge | A small computer close to the machine or the person, not in the cloud |
| Gateway | The box between simple devices and the internet |
| Local-first | The copy on your device is the main one, and it syncs with others later |
| Conflict | Two people changed the same thing, and neither saw the other's change |
| Pipeline | Steps in a row; each one takes the result of the step before |
| Event-driven | One part says "this happened", and others react by themselves |
| Lakehouse | One large, cheap store for raw and clean data, with tables that you can query |
| Data mesh | Each business team owns and offers its own data to the others |
| Hexagonal | The rules sit in the middle, and screens or hardware connect from outside |
| Actor | A small object with its own memory that handles one message at a time |
| Cell | A complete, separate copy of the system for a part of the users |
| Semantic layer | One place that defines each business number for all dashboards |
| Fixed AI workflow | Known steps in ordinary code, with a model inside one or two of them |
| AI agent | A model that chooses its own next step and uses tools |
| Sandbox | A closed space where a program can't harm anything outside |

## How to choose in five questions

Here the first question stays the same, but the next one depends on what makes your problem hard. Follow the arrow that fits.

```mermaid
flowchart LR
  q1{"1 · Is a plain database<br/>or a bought product<br/>enough?"}
  a0["Take it"]
  qd{"2 · How old may<br/>the answer be?"}
  qv{"3 · What must work<br/>without a network?"}
  qp{"4 · Who puts the<br/>changes in order?"}
  qa{"5 · Are the steps<br/>known before?"}
  d1["Batch, pipeline<br/>or lakehouse"]
  d2["Events and state<br/>in memory"]
  v1["Edge"]
  v2["Local-first"]
  p1["One actor for each<br/>shared thing"]
  i1["Fixed AI workflow"]
  i2["Agent with limits"]
  q1 -- "yes" --> a0
  q1 -- "no, data" --> qd
  q1 -- "no, device" --> qv
  q1 -- "no, people" --> qp
  q1 -- "no, AI" --> qa
  qd -- "hours" --> d1
  qd -- "under a second" --> d2
  qv -- "a decision" --> v1
  qv -- "my own work" --> v2
  qp -- "a server can" --> p1
  qp -- "nobody, all offline" --> v2
  qa -- "yes" --> i1
  qa -- "no" --> i2
```

The picture leaves out three shapes: plug-ins, cells and separate lanes. They answer other questions. Who may add parts? Whom must a fault not reach? What can't wait?

The five questions, with a hint for each:

1. **Is something plain enough?** Do the sum per second and per year before you say no.
2. **How old may the answer be?** "Real time" often means "before the nine o'clock meeting".
3. **What must work without a network?** Name the decision or the task, not the whole system.
4. **Who puts changes in order?** If everybody is online, one server can. If not, you need rules for conflicts.
5. **Are the steps known?** If you can write them down, write them in code, and let the model do only the reading or writing.

## Part A · Data that moves, and data that sleeps

Six problems with much data, or with data that only looks like much.

### 25 · Twelve hundred lessons a week

An online school publishes 1,200 lesson videos a week, each about 20 minutes long. Every video needs a sound check, three sizes, and subtitles in 5 languages. One large program does all of it. When Hindi subtitles fail at the last step, the program starts again from the first. One teacher's cat has now been converted eleven times. The team has 6 people.

**Stop and choose:** a pipeline, one large worker program, or an AI agent that manages the files?

<details><summary>Our pick, and why</summary>

- **Pick.** A pipeline. Each step reads a file from storage, writes a new one, and passes on only the address. Queues sit between the steps.
- **Why.** The steps are known, and they differ a lot in time and in the machine they need. A failed step must be repeated alone.
- **Not.** The one large program. It's simple on the first day. But it needs the largest machine for every step, and one small error repeats an hour of work.
- **First step.** Save the result of each step under a fixed name: video, step, version. If the file is there, skip the step. Give it that name only when it's complete, because half a file looks finished too. That alone saves the cat.
- **Look again when** moving files between steps costs more than the work in them. Then join two steps again.
- **Read more:** [Chapter 6 · Nine hundred films before Friday](#atl-c06).

</details>

### 26 · Rain in ninety minutes

A regional weather office computes a rain forecast four times a day. Farmers and dam operators need it within 90 minutes. The model cuts the sky into millions of small boxes, and each box must know its neighbours after every step. One run needs about 1,500 processor cores. Between runs, the machines do nothing. The budget is fixed for the year, and the director counts every machine hour.

**Stop and choose:** serverless functions, big compute, or a stream of events?

<details><summary>Our pick, and why</summary>

- **Pick.** Big compute: a group of machines with a very fast network between them. It starts for each run and goes away afterwards.
- **Why.** The boxes talk to their neighbours all the time, so this work is tightly coupled. The network decides the speed. Four short runs a day don't justify machines that wait.
- **Not.** Functions. They're good for thousands of separate small jobs. Here each one would spend its time waiting for news from its neighbours.
- **First step.** Run one old day with 400, 800 and 1,500 cores and draw the curve. More cores help less and less, and you should know where. Ask the provider how 1,500 cores can be reserved for each run, because the dam operators can't wait.
- **Look again when** the machines run for more than half of the day. Then compare with machines of your own.
- **Read more:** [Chapter 6 · Nine hundred films before Friday](#atl-c06).

</details>

### 27 · The same answer in ten years

A laboratory reads the genes of 400 samples a week. Each sample needs 30 hours on one machine. The law in its country is strict. The lab must be able to repeat any result in ten years, with exactly the same tools. Today a very careful colleague starts scripts by hand and writes the versions in a notebook. The notebook has a coffee stain on March.

**Stop and choose:** scripts with a better notebook, microservices, or batch with versioned steps?

<details><summary>Our pick, and why</summary>

- **Pick.** Batch, with each sample as one job. Every step is a container (a package with the program and all its parts) with a fixed version.
- **Why.** The law asks for a repeatable result, so inputs, versions and settings must be saved with it. Samples don't need each other, so they run side by side. 400 times 30 hours is 12,000 machine hours a week, or at least 72 machines that never stop.
- **Not.** Microservices. Nobody calls this work from a screen. You'd get services that wait for a file.
- **First step.** Take one old result and try to repeat it. Write down everything you had to guess. From now on, keep the containers and the reference data yourself, because a download page may be gone in ten years.
- **Look again when** repeating an old sample takes more than one day of a person's time.
- **Read more:** [Chapter 6 · Nine hundred films before Friday](#atl-c06).

</details>

### 28 · Two hundred milliseconds to say no

A payment company handles 6 million card payments a day. For each one it has 200 milliseconds to say yes or no. The old rules look only at the amount. The clever model looks at the last hour of the card, but it reads a data warehouse that's one night old. So a stolen card buys nine coffee machines before breakfast. Honest customers are refused at the airport.

**Stop and choose:** a larger warehouse, a language model that judges each payment, or event-driven with card profiles in memory?

<details><summary>Our pick, and why</summary>

- **Pick.** Event-driven. Each payment event updates a small profile of the card in memory. One scoring service reads the profile, runs a small model and fixed rules, and answers.
- **Why.** The answer must be fast, and it needs facts that are seconds old. 6 million a day is only about 70 a second on average, so plan for the peak.
- **Not.** The language model. It's usually too slow for 200 milliseconds, and its choice is hard to explain to a refused customer. It can help an investigator to sum up a case later.
- **First step.** Add one number to today's rules: payments with this card in the last 10 minutes. Then write the plain rule that answers when the model is late.
- **Look again when** more than 1 in 1,000 answers comes from the plain rule.
- **Read more:** [Chapter 8 · The parcel that heard everything](#atl-c08).

</details>

### 29 · The report that stops the shop

A furniture maker has 45 people and one application with a 6 GB database. The boss receives 25 reports. On the last day of the month, one large report makes the order screen freeze, and the sales team goes for a walk. A consultant proposes a lakehouse, streaming and a data team of four. The IT department is one woman and her very patient dog.

**Stop and choose:** a lakehouse, a read copy with a bought reporting tool, or an event-driven data platform?

<details><summary>Our pick, and why</summary>

- **Pick.** A read copy of the database, and a bought reporting tool on top of it.
- **Why.** 6 GB fits on a telephone. The only real trouble is that reports and orders use the same machine at the same moment. One person must be able to look after everything.
- **Not.** The lakehouse. It's an excellent answer for many sources and huge data. Here it would be larger than the company's whole IT, and the dog can't be on call.
- **First step.** Make the copy and move the worst report to it. Ask the boss which 5 of the 25 reports he opened last month. Build those first.
- **Look again when** you must join data from more than 3 systems each day, or a report runs longer than 10 minutes on the copy.
- **Read more:** [Chapter 16 · Two truths about Tuesday](#atl-c16).

</details>

### 30 · One number, seven answers

A telephone company has 7 dashboards that show "active customers". They show 7 different numbers. Marketing counts everyone with a contract, finance counts everyone who paid. Some numbers come from a night job, others from a live stream with its own copy of the rule. The auditor asks which one stands in the yearly report. Eleven people answer at once.

**Stop and choose:** a lakehouse with one path and one definition, an eighth dashboard, or a data mesh for all teams?

<details><summary>Our pick, and why</summary>

- **Pick.** A lakehouse with one path. The raw data arrives once, the rule is written once, and all dashboards read the number from one semantic layer.
- **Why.** The auditor needs one number with a known origin. Two paths with two copies of a rule will drift apart. The company has enough data and people to run this.
- **Not.** The eighth dashboard, although it's ready on Friday. A data mesh is about ownership in large companies, and it comes later, if at all.
- **First step.** Put finance and marketing in one room for an hour. Often they need two numbers with two honest names. Lopamudra asks, "And who owns each?"
- **Look again when** two dashboards show a different value for the same name. Check it with an automatic test each morning.
- **Read more:** [Chapter 16 · Two truths about Tuesday](#atl-c16).

</details>

## Part B · Things with a plug

Machines don't read your release notes. They need to work today, with or without a network.

### 31 · Fifty thousand quiet meters

An energy company installs 50,000 smart meters. Each sends a value every 15 minutes. The proposal from a supplier has 14 products, three of them for "big data", and a drawing that needs two sheets of paper. The team has 5 people. Customers want to see yesterday's use, and invoices go out once a month. Nobody has divided anything by anything yet.

**Stop and choose:** web-queue-worker with one database, a streaming platform, or space-based?

<details><summary>Our pick, and why</summary>

- **Pick.** Web-queue-worker: a thin receiver, a queue, a few workers, and one ordinary database with a table that's divided by month.
- **Why.** Do the sum. It's 4.8 million values a day, or about 56 a second. That's quiet. Even if all meters report within the same five minutes, it's 167 a second. A year brings about 1.75 billion short rows, so sum up old months and move them out. Five people can run this.
- **Not.** The 14 products. They fit millions of devices or answers within seconds. Yesterday's use can wait until morning.
- **First step.** Write a small program that plays 50,000 meters for a day. Let the meters choose a random second, so they don't all speak at once.
- **Look again when** you pass a million meters, or someone needs an alarm within seconds.
- **Read more:** [Chapter 6 · Nine hundred films before Friday](#atl-c06) and [Chapter 15 · The milk that phoned home](#atl-c15).

</details>

### 32 · Forty biscuits a second

In a factory, 40 biscuits a second pass under a camera. About 100 milliseconds later, a small jet of air blows broken ones off the belt. The camera pictures go to a model in the cloud, which answers in about 300 milliseconds, on good days. By then the broken biscuit has left, and an innocent one flies away. The internet connection stops about 3 times a month. The line must never wait.

**Stop and choose:** a faster cloud model, serverless functions near the factory, or an edge computer on the line?

<details><summary>Our pick, and why</summary>

- **Pick.** Edge. A small computer beside the belt runs the model and controls the air. The cloud trains new models and collects numbers.
- **Why.** A new biscuit comes every 25 milliseconds, and its answer must be there within 100. A cloud far away can't promise that every time. The line must also run when the connection is gone.
- **Not.** A faster cloud model. The road there and back is the problem, not the model.
- **First step.** Let the edge computer only watch for two weeks, and compare its choice with a person's. Then connect the air. Put a second, ready computer on the shelf.
- **Look again when** updating all lines takes more than a day of walking around. Then you need managed updates in rings.
- **Read more:** [Chapter 15 · The milk that phoned home](#atl-c15).

</details>

### 33 · Where are the vans?

A flower wholesaler has 800 vans. Customers phone all day and ask where their roses are. The 4 developers are excited: maps, live dots, a stream of positions! They plan their own boxes for the vans, an ingest service and a mobile app. The estimate is 14 months. Wedding season starts in 4. The vans are ordinary vans.

**Stop and choose:** your own IoT platform, a bought fleet tracking product, or an actor for each van?

<details><summary>Our pick, and why</summary>

- **Pick.** Buy a fleet tracking product. Your developers connect it to the orders, so a customer sees "your roses are about 20 minutes away".
- **Why.** Tracking a van is the same for flowers, bread and parcels. Season starts in 4 months. Only the link between van and order is yours.
- **Not.** Your own platform. The dots on the map are the fun part. Then come broken boxes, SIM cards and a van that parks in a tunnel.
- **First step.** Try a product in 10 vans for two weeks. Ask the drivers what they think, and agree with them on when tracking is off.
- **Look again when** you need data that no product gives, or the yearly fee is higher than a team of your own.
- **Read more:** [Build, buy or partner](#ea-build-buy) and [Chapter 15 · The milk that phoned home](#atl-c15).

</details>

### 34 · The lift that thinks ahead

A lift maker writes software that plans which floor comes next. It runs on 4 different controller boards. The code for the planning is mixed with the code for motors and buttons, so each new board means a new copy. Tests need a real tower, and one round takes 6 weeks. The safety part has its own approved controller. Each change near it needs a new approval by law.

**Stop and choose:** hexagonal inside the device, planning in the cloud, or plug-ins that building owners install?

<details><summary>Our pick, and why</summary>

- **Pick.** Hexagonal inside the device. The planning is pure code in the middle. Each board gets an adapter for its motors, doors and buttons. The approved safety part stays separate and untouched.
- **Why.** The approval rule rewards a clear border between planning and safety. Pure planning code can be tested on a laptop, with a million invented trips a night. The tower is then only for the last test.
- **Not.** Planning in the cloud. A person on floor 9 won't accept "no connection" as an answer from a lift.
- **First step.** Write down the few things the planner needs: calls, position, load. Move one rule behind that border and test it without a tower.
- **Look again when** a new board needs changes in the planning code. Then something has leaked through the border.
- **Read more:** [Chapter 3 · One rule in four places](#atl-c03).

</details>

### 35 · The band that knows how you slept

A start-up makes a sleep band for 90,000 people. The band measures the pulse once a second, which gives 86,400 values a day. All of them go to the cloud, and the phone app shows a picture of the night. On a camping trip, users see an empty screen. A new health data law asks why the company needs all these heartbeats at all. The meeting becomes very quiet.

**Stop and choose:** a bigger cloud store, local-first on the phone, or a lakehouse?

<details><summary>Our pick, and why</summary>

- **Pick.** Local-first. The phone keeps the raw values and computes the night. Only an encrypted backup leaves it, and only if the user wants one.
- **Why.** The law asks you to collect no more than you need. One person owns this data, so there's almost nothing to merge. It also works in a tent.
- **Not.** The bigger store. You'd pay to keep about 7.8 billion values a day that you don't need, and have to protect them all.
- **First step.** List each value that leaves the phone, with its reason. Delete those without one. Then move the night picture to the phone.
- **Look again when** the user shares data with a doctor. That needs a server part, with clear consent.
- **Read more:** [Chapter 14 · No signal in the valley](#atl-c14).

</details>

### 36 · The phone that reads aloud

An app reads printed words aloud for people who can't see well: a medicine box, a menu, a letter from the bank. It has 250,000 users. Each picture goes to a large model in the cloud. It reads well, but takes 4 seconds, and it's silent in a cellar shop without a signal. Some users never show it a private letter, because they don't know who sees it.

**Stop and choose:** a small model on the device, a faster cloud model, or an AI agent with several tools?

<details><summary>Our pick, and why</summary>

- **Pick.** Edge, in its smallest form: a small reading model on the phone itself. The cloud model stays as a button, "try harder", for difficult pictures. The app says each time that this picture will leave the phone.
- **Why.** Reading printed text is a narrow task, so a small model can do it well. People need the answer in a second, in a cellar, and in private.
- **Not.** The agent. The job is one step: picture in, words out. More steps would add waiting and more ways to be wrong.
- **First step.** Collect 300 real pictures with permission: folded, dark, shiny. Compare the small and the large model on them. Test on the oldest phone you support. The app must say when it isn't sure, because 5 and 50 look alike on a medicine box.
- **Look again when** users press "try harder" for more than 1 picture in 10.
- **Read more:** [Chapter 15 · The milk that phoned home](#atl-c15) and [Chapter 17 · Nine agents for one letter](#atl-c17).

</details>

## Part C · Play, talk and write together

Several people touch the same thing. The question is who puts their changes in order.

### 37 · Ninety thousand games of ludo

An online ludo game has 90,000 matches at the same time on holidays, with 4 players each. All 18,000 moves a second go to one database, which is at its limit. Each move reads the board, checks the rule and writes it back. When two players tap in the same moment, one token jumps to a wrong place. An aunt in Pune has it on video and wants justice. The team has 9 developers.

**Stop and choose:** an actor for each match, one table with stronger locks, or a queue for all moves?

<details><summary>Our pick, and why</summary>

- **Pick.** Actors. Each match is one actor that keeps its board in memory and handles one move at a time. It saves after each round, and when the match ends.
- **Why.** Matches never need each other, so 90,000 small worlds spread easily over machines. One move at a time removes the double tap. The database gets one save for each round, not for each move. The price: after a crash, players may repeat one round.
- **Not.** Stronger locks. They'd stop the double tap, but give more work to a database that's already full. In one queue for all moves, 90,000 matches would wait for each other without a reason.
- **First step.** Move the rules into a small part without a database. Then replay the aunt's match, move by move, as a test.
- **Look again when** one actor gets far too busy, such as a final with a million viewers. Give viewers a separate copy.
- **Read more:** [Chapter 9 · The kite festival with a million strings](#atl-c09).

</details>

### 38 · Four million people, one silence

A chat product for companies has 4 million users in 30,000 companies, and 45 engineers. The servers are doubled, the databases have copies. Still, three times last year everybody lost their messages for an hour. Once it was one wrong setting, once a very active customer, once a release at lunch. Without chat, people in one office discovered that their neighbours have voices.

**Stop and choose:** more copies of everything, microservices, or cell-based?

<details><summary>Our pick, and why</summary>

- **Pick.** Cell-based. Each cell is a complete chat system for some of the companies, with a fixed maximum size. A thin router knows which company lives where.
- **Why.** Doubled servers don't help when the same bad setting reaches them all. With 10 cells of equal size, one bad cell silences about 10% of the users. Companies are a natural border. But settings and releases must also go cell by cell, or a bad one still reaches all.
- **Not.** Microservices alone. They separate teams and code, but the bad setting would still reach everyone.
- **First step.** Change how you release: one small group of companies first, then wait an hour. That helps before the first cell exists.
- **Look again when** many companies share chat rooms with each other. Then the border is in the wrong place.
- **Read more:** [Chapter 10 · The ship with twelve rooms](#atl-c10).

</details>

### 39 · Thirty hands on one whiteboard

A shared whiteboard is used in workshops, with up to 30 people on one board. About 12,000 boards are open at the same time. Two people often drag the same yellow note, and it jumps between them like a tennis ball. Everybody is online; without a network there's no workshop. One of the 8 developers has read about CRDTs, data types that merge changes by themselves, and is very happy.

**Stop and choose:** local-first with CRDTs, an actor for each board, or saving the whole board every second?

<details><summary>Our pick, and why</summary>

- **Pick.** An actor for each board. It gives every change a number, sends it to all, and saves a list of changes. For each note, the later move wins.
- **Why.** Everybody is online, so one place can decide the order. That's much easier to understand and to test than merging. Thirty people make little traffic.
- **Not.** CRDTs. They're the right tool when people work for hours without a connection. Here you'd carry their extra data and rules for nothing.
- **First step.** Show who's holding a note, with a name and a colour. Until they let go, nobody else can drag it. People solve most conflicts themselves when they see each other.
- **Look again when** more than about 5% of users ask to work offline.
- **Read more:** [Chapter 9 · The kite festival with a million strings](#atl-c09).

</details>

### 40 · Five days without a signal

A survey office sends 600 people to mountain villages. They ask 90 questions in each house and are away for up to 5 days without a signal. The current app is a website. It keeps answers in the browser and hopes. Last spring, 1,900 finished interviews vanished when the phones cleaned up their storage. One old gentleman had to explain his goats a second time.

**Stop and choose:** a website with a cache, paper and scanning, or a local-first app?

<details><summary>Our pick, and why</summary>

- **Pick.** A local-first app with its own database on the phone. An outbox sends finished interviews when there's a signal, and deletes nothing before the server confirms.
- **Why.** Five days without a network is the normal case here. Each house belongs to one interviewer, so two people hardly ever change the same record. That makes sync simple.
- **Not.** The website with a cache. A browser may clear its storage, and you can't build five days of work on a hope.
- **First step.** Put one phone in flight mode for five days and do 40 interviews. Encrypt the data, because phones get lost. Add a copy to a second phone each evening.
- **Look again when** two people must edit the same house. Then you need real conflict rules.
- **Read more:** [Chapter 14 · No signal in the valley](#atl-c14).

</details>

### 41 · The right page on the second device

An e-book shop has 70,000 readers. They read on the phone in the train, and on a tablet in bed. The tablet always opens the wrong page. The shop runs on one plain application with 2 developers. A blog post convinces them that they need a sync engine, an event log and "eventual something". All they need to store is one place in the text for each book and reader.

**Stop and choose:** a sync engine, an event-driven reading platform, or one more table in the plain application?

<details><summary>Our pick, and why</summary>

- **Pick.** One more table in the layered monolith: reader, book, place, time, device. The app sends the place when you stop, and asks for it when you open.
- **Why.** The data is tiny, and one person owns it. If it's wrong, somebody turns a page. Two developers have many other wishes to serve.
- **Not.** The sync engine. It solves lost work between people. Nobody loses work here.
- **First step.** Choose the rule with care. "The furthest place wins" is wrong for people who read a book twice. Use the place that was read last, and ask when the jump is large: "Go to chapter 9?" Don't store a page number, because a phone page holds less text than a tablet page.
- **Look again when** readers write long notes on two devices offline. Notes are real work, and they need better rules.
- **Read more:** [Chapter 3 · One rule in four places](#atl-c03).

</details>

### 42 · Fifty million messages, one code

A shopping app sends 50 million notifications a day: sale offers, parcel news and login codes. They all wait in one line. On sale mornings, marketing sends 30 million offers at ten. A customer who wants to log in gets the code after 11 minutes, when it's no longer valid. In between, the app tells him that socks are cheaper today. Eight people run the system.

**Stop and choose:** event-driven with separate lanes, a larger queue, or one function that sends everything?

<details><summary>Our pick, and why</summary>

- **Pick.** Event-driven, with a separate lane for each kind of message. Codes get their own lane, their own workers and their own sending limit.
- **Why.** The average is about 580 a second, which is fine. The mix is the trouble. A code is worth something for a minute, an offer for a day.
- **Not.** A larger queue. The line would hold more socks, and the code would still stand behind them.
- **First step.** Give codes their own queue this week. Set a target: 99% are sent within 5 seconds. Give each message an end time, so that old codes are thrown away.
- **Look again when** one lane delays another, or one bad template stops them all. Then separate them further, in cells.
- **Read more:** [Chapter 8 · The parcel that heard everything](#atl-c08).

</details>

## Part D · Tools and helpers

These are tools for makers and helpers with a model inside. Here the word "agent" is most tempting, so read slowly.

### 43 · Two hundred strangers in your editor

A company makes an editor for music notes. Users beg for extra functions: guitar tables, old church signs, a button that plays wrong notes on purpose. The 7 developers can't build all that. About 200 outsiders offer to write extensions. In the first try, extensions ran inside the editor, and one of them froze it during a concert rehearsal.

**Stop and choose:** plug-ins in a separate process, add every wish to the core, or a public API only on the server?

<details><summary>Our pick, and why</summary>

- **Pick.** Plug-in shape. The core stays small. Extensions run in a separate process, talk through a versioned contract, and must ask before they touch files or the network.
- **Why.** You need strangers' ideas without strangers' faults. A separate process can hang, and the editor still plays. VS Code on the desktop also [runs extensions in a process of their own](https://code.visualstudio.com/blogs/2022/11/28/vscode-sandbox), away from the screen.
- **Not.** Every wish in the core. After two years, 200 functions depend on each other, and nobody dares to remove the church signs.
- **First step.** Rebuild two of your own functions as extensions, using only the public contract. You'll find the missing parts before strangers do.
- **Look again when** more than half of the extensions break with a new version. Then the contract shows too much of the inside.
- **Read more:** [Chapter 5 · The plug-in that ate the shop](#atl-c05).

</details>

### 44 · Sixty scripts and one tired folder

An operations team of 25 has a shared folder with 60 scripts. Three are named "final". Two of them delete old backups, and one deletes the new ones. Everybody has a private copy with small repairs. A developer proposes an operations platform with a web page, logins and a job service. The team only wants to run the right script on a Monday morning.

**Stop and choose:** an operations platform, one command-line program, or a function for each script?

<details><summary>Our pick, and why</summary>

- **Pick.** One plain command-line program with subcommands, in one repository. No server at all. Inside, it's a tiny layered application.
- **Why.** The users are 25 people who like a terminal. The trouble is unknown versions and unclear names. One program with one version number ends both.
- **Not.** The platform. It would need its own operations team, and that's the team with the 60 scripts.
- **First step.** Today, remove the script that deletes the new backups. Then find the 10 scripts that people really use, and move those. Dangerous commands first show what they would do, and act only after a clear yes.
- **Look again when** people without a terminal need it, or an auditor wants to know who ran what.
- **Read more:** [Chapter 3 · One rule in four places](#atl-c03).

</details>

### 45 · Eighteen thousand manuals

An engineering firm has 18,000 manuals and reports. Its 300 engineers search by asking a colleague who has been there for 30 years. He's on holiday. The firm wants "an AI that knows everything". An answer without a source is worthless here, because someone will build a bridge railing with it. Some projects are secret, even inside the house.

**Stop and choose:** a team of agents, a model trained on all documents, or a fixed flow with search and one model call?

<details><summary>Our pick, and why</summary>

- **Pick.** A fixed AI workflow with two steps. Search finds the right passages, and one model call answers from them, with document and page.
- **Why.** The steps are always the same. The search can filter by project rights before the model sees a word. Each answer can be checked with one click.
- **Not.** A model trained on the documents. It can't show a page number reliably, and it can't forget a secret project for one reader.
- **First step.** Write 100 real questions with the right page. Improve the search until the right page is in the first five results for at least 90 of them. Only then add the model. If the search finds nothing, the answer is "not found".
- **Look again when** more than 1 question in 10 needs facts from several documents, step by step.
- **Read more:** [Chapter 17 · Nine agents for one letter](#atl-c17) and [Why RAG exists](#rag-fundamentals).

</details>

### 46 · Readers who bought this

An online bookshop has 300,000 customers and 40,000 titles. The front page shows the same ten books to everybody, and four are about tax. The owner wants recommendations "in real time, like the big ones". The 5 developers look at streams, feature stores and graphics cards. Their customers buy a book about every two months, usually on a Sunday evening.

**Stop and choose:** a nightly batch, a real-time stream, or a language model for each visit?

<details><summary>Our pick, and why</summary>

- **Pick.** A nightly batch. A simple model writes 20 ideas for each customer into a table, and the website reads it. That's 6 million short rows.
- **Why.** Taste doesn't change between breakfast and lunch. A table is quick to read, and if the job fails, yesterday's ideas are still good.
- **Not.** The stream. It's useful where each click changes the wish, as with short videos. Here you'd run it all week for Sunday evening.
- **First step.** Start without a model: "people who bought this also bought". Show it to half of the visitors and compare the sales. Remove books they already own.
- **Look again when** more than a third of the visitors are new, so the table knows nothing about them.
- **Read more:** [Chapter 6 · Nine hundred films before Friday](#atl-c06) and [Chapter 16 · Two truths about Tuesday](#atl-c16).

</details>

### 47 · Six thousand invoices, 240 layouts

A building company gets 6,000 invoices a month from 240 suppliers. No two look alike, and one supplier writes them by hand, in green. Three people type them in. A demo with an AI agent went well: it read an invoice, searched the order, and paid it. The auditor asked it to do the same again. The second time, it chose another account.

**Stop and choose:** the AI agent, a fixed AI workflow, or a template for each supplier?

<details><summary>Our pick, and why</summary>

- **Pick.** A fixed AI workflow. A model reads the fields from the picture. Plain code checks the sum, the order, the supplier's bank account, and whether the invoice came twice. At first, a person approves every payment.
- **Why.** The audit asks for the same rule each time, and rules belong in code. The steps are known. Only the reading is hard, and there the model is strong.
- **Not.** The free agent. It would choose its own way to spend money. With 240 templates, one breaks each time a supplier changes a layout.
- **First step.** Take 200 old invoices with known results. Measure each field alone, because a wrong date is cheaper than a wrong amount.
- **Look again when** people correct fewer than 1 in 100. Then let small invoices pass if every check fits, and look at a few of them each week.
- **Read more:** [Chapter 17 · Nine agents for one letter](#atl-c17).

</details>

### 48 · Nine hundred small repairs

A software house has 35 developers and 900 waiting repairs: old libraries, warnings, missing tests. Each is small, and no two need quite the same steps. Sometimes you read three files, sometimes you follow an error through twelve. Nobody wants to do them, and the list grows by 20 a week. The code has good automatic tests. Somebody suggests a fixed flow of five steps with a model.

**Stop and choose:** a fixed AI workflow, a free AI agent in a sandbox, or a hired team for two years?

<details><summary>Our pick, and why</summary>

- **Pick.** A free AI agent in a sandbox. It gets one repair, a copy of the code and a limit on steps. It ends with a proposal, never with a release.
- **Why.** The steps can't be known before. The tests show the agent most of its mistakes, and a person reviews each change. A bad try costs a few minutes and is thrown away.
- **Not.** The fixed flow. It would fit the easy third and stop at the first surprise.
- **First step.** Try 30 repairs of one kind. Give it no passwords and no way to production. It may add tests but not change old ones, or it can "repair" a test in place of the code. Count accepted proposals, and the minutes of review.
- **Look again when** fewer than half of the proposals are accepted, or review takes longer than the repair itself.
- **Read more:** [Chapter 17 · Nine agents for one letter](#atl-c17).

</details>

## What the 24 answers have in common

Again the same few forces return. This table shows them, with the shape that usually follows.

| Pattern of forces | Usual shape | Scenarios |
|---|---|---|
| It sounds large, but the sum is small | A queue and one database, a read copy, or one more table | 29, 31, 41 |
| Everybody has this need | Buy the product, and build only the link to your own work | 33 |
| Tools for a few experts | One plain program without a server | 44 |
| Long work in known steps | A pipeline, or batch jobs | 25, 27, 46 |
| One huge calculation, a few times a day | Big compute that comes and goes | 26 |
| One definition for many readers | Lakehouse with one path and a semantic layer | 30 |
| The answer needs facts that are seconds old | Events, with state in memory | 28 |
| Messages of different urgency | Event-driven, with separate lanes | 42 |
| A device must answer at once, even without a network | Edge | 32, 36 |
| A person must work, or keep data private, without a network | Local-first | 35, 40 |
| Many people change one thing, all online | One actor for each thing | 37, 39 |
| One fault must not reach everybody | Cells | 38 |
| Code that must live with other people's code or hardware | Plug-ins, or a hexagonal core | 34, 43 |
| Text or pictures in, but known steps | Fixed AI workflow | 45, 47 |
| Unknown steps, a good test, and a cheap mistake | Free agent in a sandbox | 48 |

Three things stand out:

- **Do the sum first.** 50,000 meters are 56 messages a second. That number removes most of the drawing.
- **"Offline" isn't one thing.** A machine that must decide needs an edge. A person who must work needs a local copy.
- **A free agent needs three gifts.** They are a sandbox, a test that says right or wrong, and a person who approves.

## Practise with your team

This exercise takes 45 minutes. You need four to eight people, paper, a clock and a calculator.

1. **Choose (5 minutes).** Pick a scenario from a field that you do *not* work in. Read it aloud, with the answer closed.
2. **Do the sum (5 minutes).** Work out events per second, data per year, or cost of one mistake. Write it large on a sheet.
3. **Two camps (10 minutes).** Half of the group defends the simplest option, the other half the strongest one. After five minutes, change sides.
4. **Cut the cable (10 minutes).** What still works after one hour without a network? After five days? Say who notices first.
5. **Open the answer (5 minutes).** Compare the reasons. Would you give a different first step?
6. **Your own system (10 minutes).** Find one part of your system that's larger than its sum. Write one line: "This could be a ... if ...".

End with one question from Maitreyi: "How will we know?" Agree on one number to measure before you meet again.

## Key takeaways

- Do the sum before you choose the product. Many "big data" problems are small.
- Put a decision where it must be made in time, even when the network is gone.
- If everybody is online, let one place put the changes in order.
- Write each rule once, and let all dashboards read it.
- Copies protect you from a broken machine. Cells keep a bad change small, if you release cell by cell.
- Known steps belong in code. Give a model only the reading, the writing or the judging of text.
- Let an agent choose its own steps only where a mistake is cheap and a test can catch it.

## What next?

- Go back to [Scenario bank 1 · Business software](#atl-scenarios-1) and try the group that you skipped.
- Compare the marks of all shapes: [the Atlas cards](#atl-cards).
- See how shapes work together in one real system: [Chapter 19 · The morning of six clients](#atl-c19).
- Learn how to move from the shape you have: [Chapter 18 · Moving the temple stone by stone](#atl-c18).

Two questions for your team:

1. Which of your decisions would stop if the network were gone for an hour?
2. Where do you use a model or a stream for a job that ten lines of code could do?

You can also write scenario 49 yourself, from your own work. Send it to a colleague with the answer closed.

## Sources

The situations and their numbers are made up. These pages stand behind the shapes in the answers.

- Big compute style: https://learn.microsoft.com/azure/architecture/guide/architecture-styles/big-compute
- Web-queue-worker style: https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/web-queue-worker
- Offline work in IoT Edge: https://learn.microsoft.com/azure/iot-edge/offline-capabilities
- Local-first software: https://www.inkandswitch.com/essay/local-first/
- Virtual actors in Orleans: https://learn.microsoft.com/en-us/dotnet/orleans/overview
- Cell-based architecture: https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/what-is-a-cell-based-architecture.html
- Jay Kreps on one path for data: https://www.oreilly.com/radar/questioning-the-lambda-architecture/
- Data mesh principles: https://martinfowler.com/articles/data-mesh-principles.html
- Extension host in VS Code: https://code.visualstudio.com/blogs/2022/11/28/vscode-sandbox
- AI agent design patterns: https://learn.microsoft.com/azure/architecture/ai-ml/guide/ai-agent-design-patterns
