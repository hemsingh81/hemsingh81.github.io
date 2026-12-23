---
title: Scenario bank 1 · Business software, from one shop to a whole bank
track: The Architecture Atlas
date: 2026-12-23
summary: 24 small, real-feeling situations from offices, shops, banks and ministries. Choose a shape first, then open our answer and argue with it.
---

A clinic with a parrot, a bank with a very old computer, a family that sells sweets. Each one needs a decision about software, and you make it. This page is a gym for the shapes you met in the chapters.

## Learning objectives

After reading this page, you'll be able to:

- Read a short situation and name the two or three forces that decide.
- Choose a shape for common business software, and say what it costs.
- Explain why the tempting other choice would hurt.
- Notice when the best answer is to buy, to wait or to build nothing.
- Name a measurable sign that tells you to look again.

## In short

Here's how to use this page. Take one scenario at a time.

1. Read the situation. Underline the numbers.
2. Stop at **Stop and choose**. Pick one of the three shapes and say why, aloud or on paper.
3. Only then open the answer.

Our picks are a judgement for the facts on the page. Change one number, and the answer can change too. If you disagree and can name the force, you've learned more than someone who agreed quickly.

Many of the winners here are dull: a bought product, one plain application, a spreadsheet. That's not an accident. Most business software is small, and its problems are rules and people, not load.

> **Related tracks:** [Map of all shapes](#atl-story) · [One-page cards](#atl-cards) · [Scenario bank 2](#atl-scenarios-2) · [Build or buy](#ea-build-buy)

## Words you need

These words come back in many of the answers.

| Word | Simple meaning |
|---|---|
| Force | A fact that pushes the design one way: a number, a rule, a date, a team |
| Shape | An architecture style, such as a modular monolith or event-driven |
| Monolith | One application that is built and released as one piece |
| Module | A part inside an application, with its own tables and a clear door |
| Tenant | One customer organisation that shares a system with others |
| Stamp | A complete copy of the system, made from the same code, for some of the customers |
| Queue | A waiting line for work, so that the sender doesn't have to wait |
| Worker | A program that takes work from a queue and does it in the background |
| Adapter | A small part that translates between your code and something outside |
| Hub | A middle place that connects many systems, so they don't call each other directly |
| Layered | Code in levels: screen, rules, database |
| Vertical slice | One folder with all the code for one task, from screen to database |
| Hexagonal | Business rules in the middle; screens and databases connect from outside |
| Service-based | A few big services, often with one shared database |
| Microservices | Many small services, each with its own data and its own release |
| Event-driven | One part says "this happened", and others react by themselves |
| Space-based | Busy data lives in the memory of several machines; the database follows later |
| Micro-frontend | One screen made of panels from different teams |
| Serverless functions | Small pieces of code that start on demand, on machines you don't manage |
| Strangler fig | You replace an old system part by part, while it keeps running |
| Audit trail | A record of who decided what, when and by which rule |

## How to choose in five questions

This flowchart gives you a first candidate, not a final answer. Go from top to bottom and stop at the first strong "yes".

```mermaid
flowchart TD
  q1{"1 · Can we buy it,<br/>or live without it?"}
  q2{"2 · Must you live with<br/>an old system that is<br/>risky to change?"}
  q3{"3 · Must parts be kept<br/>apart by law or contract?"}
  q4{"4 · Does heavy work come<br/>in bursts?"}
  q5{"5 · Do many teams wait<br/>for each other?"}
  a1["Buy, or build nothing"]
  a2["Hub, plug-ins or<br/>part by part"]
  a3["Shared core,<br/>separate stamps"]
  a4["Queue and workers,<br/>functions, or static pages"]
  a5["Service-based first,<br/>then microservices"]
  a6["One application<br/>with good inner walls"]
  q1 -- "yes" --> a1
  q1 -- "no" --> q2
  q2 -- "yes" --> a2
  q2 -- "no" --> q3
  q3 -- "yes" --> a3
  q3 -- "no" --> q4
  q4 -- "yes" --> a4
  q4 -- "no" --> q5
  q5 -- "yes" --> a5
  q5 -- "no" --> a6
```

The same five questions, with what to ask in the room:

1. **Buy or skip?** Is this work special to us? What happens if we do nothing for a year?
2. **What's there already?** Who understands it, which part hurts most, and can your team change it safely?
3. **What must stay apart?** Which law, contract or auditor will check, and how?
4. **When is it busy?** What's the load on a normal day, and on the worst day?
5. **Who waits for whom?** How many teams, and how often does one stop another?

Real systems often get two answers. Then one shape is the house, and the other is a room in it. The picture leaves out the rarer shapes, so don't expect it to solve all 24.

## Part A · Small teams, small systems

Here the budget is small and every hour counts. Simple things win often.

### 1 · One clinic, one parrot

A clinic has 4 doctors, 2 receptionists and about 130 visits a day. Bookings live in a paper diary. The phone rings 60 times each morning, and a parrot in the waiting room has learned to shout "Please hold!". The owner's cousin offers to build a booking app in six months. The yearly budget is about the price of a used motorbike. Nobody there can repair software.

**Stop and choose:** a layered monolith, a bought booking product, or serverless functions?

<details><summary>Our pick, and why</summary>

- **Pick.** Buy a booking product. Keep the paper diary for two weeks beside it.
- **Why.** Thousands of clinics have the same need, so nothing here is special. Nobody can repair an app at 8 in the morning. Patient data also needs care that a product team does every day.
- **Not.** The cousin's app. Building is the cheap part. Backups, security updates and reminder messages would need him for years, and one day he'll get a job.
- **First step.** Try three products for one afternoon each, with a real Monday from the diary. Ask each supplier three things. What does it cost each year? Where is the data kept? How do we get it out?
- **Look again when** the receptionists keep a second list outside the product for more than 10 bookings a day.
- **Read more:** [Build, buy or partner](#ea-build-buy) and [Chapter 1 · The jar of it depends](#atl-c01).

</details>

### 2 · Three developers and no users

A start-up wants to help music teachers plan lessons and send invoices. It has 3 developers, no users yet and money for five months. An investor asks, "Will it work for a million users?" One developer has already drawn 11 services on the whiteboard. They change their mind about the product roughly every Thursday, after talking to real teachers.

**Stop and choose:** microservices, an event-driven system, or a layered monolith?

<details><summary>Our pick, and why</summary>

- **Pick.** A layered monolith: one application, one database, pages made on the server, on a managed platform.
- **Why.** The biggest risk is that nobody wants the product, not that too many people do. Three people need to change everything quickly. The boundaries aren't known yet, because the idea still moves each week.
- **Not.** Eleven services. That's almost four for each person. A new idea would touch several of them, and the five months would go into pipelines and network errors.
- **First step.** Put one lesson plan and one invoice online for five teachers by Friday. Set up automatic release and a tested backup in the same week.
- **Look again when** more than 8 developers work in it, or two teams block each other twice a week. Then draw inner walls first.
- **Read more:** [Chapter 3 · One rule in four places](#atl-c03).

</details>

### 3 · Four sweet shops and a nephew

A family runs 4 sweet shops with 90 kinds of sweets. Every evening, each shop phones the kitchen and says what it needs for tomorrow. Grandmother writes it all down. Twice last month "50 laddus" became "15 laddus". A nephew who studies computers proposes an ordering platform with an app for each shop. Five people would use it, once a day.

**Stop and choose:** a shared spreadsheet, a local-first app, or a modular monolith?

<details><summary>Our pick, and why</summary>

- **Pick.** A shared online spreadsheet. One tab for each day, one column for each shop, and only the amounts can be changed.
- **Why.** Five people write once a day. The real trouble is hearing a number wrongly, and a typed number can't be misheard. Everybody can learn it in ten minutes.
- **Not.** The platform. It would need logins, hosting and updates, and the nephew's exams are in March. The family would then depend on one student for every morning's sweets.
- **First step.** Make the sheet tonight. Lock the names of the sweets, and add a warning for amounts far above normal. For one week, phone as well and compare.
- **Look again when** more than 8 people edit it, there's more than one wrong order a week, or stock and payment must join in. Then buy a small shop product.
- **Read more:** [Chapter 1 · The jar of it depends](#atl-c01).

</details>

### 4 · Fifty-five screens for forty people

A transport company runs on one internal admin tool: 55 screens, 40 users, 3 developers. Screens rarely have much in common. One changes a driver's holiday, another corrects a fuel bill. But the code has five shared layers, so a small new field needs changes in nine files. The office waits about 12 days for a tiny change. Users have started to bring biscuits to the developers.

**Stop and choose:** vertical slices in one application, stricter layers, or one service for each department?

<details><summary>Our pick, and why</summary>

- **Pick.** Vertical slices inside the same single application. One folder holds everything for one task: screen, rule and query.
- **Why.** Changes arrive screen by screen, so the code should be cut the same way. Three people can keep the whole tool in their heads. Forty users give no load worth a discussion.
- **Not.** A service for each department. The waiting comes from nine files, not from one release. Services would turn nine files into nine files and a network.
- **First step.** Take the next three requests and build each as a slice. Leave the old screens alone until they need a change. Count the files you touch.
- **Look again when** the same rule sits in three slices, or a rule about money sits in two. Move that rule into one shared place with a test.
- **Read more:** [Chapter 3 · One rule in four places](#atl-c03).

</details>

### 5 · The museum that was on television

A museum's website has 900 pages in 5 languages, written by 3 editors. On a normal day 200 people visit in an hour. Then a television show talks about a 2,000-year-old spoon, and 30,000 people arrive within the hour. The site builds each page from a database for each visitor, so it stops answering. The spoon has never been so popular, and nobody can see it.

**Stop and choose:** more database servers, a single-page app, or a static site?

<details><summary>Our pick, and why</summary>

- **Pick.** A static site. Pages are made once, when an editor publishes, and sent from many places near the reader. Editors keep a friendly writing tool.
- **Why.** Everybody reads the same pages. Content changes a few times a day, not a few times a second. A ready file can serve 30,000 people as calmly as 200.
- **Not.** More database servers. They would sit idle almost every day, and you'd still do the same work 30,000 times. A single-page app would only move the waiting to the visitor's phone.
- **First step.** Export the 50 most-read pages as files and put them behind a content delivery network. Measure the time to first text on a cheap phone.
- **Look again when** publishing takes longer than 10 minutes, or visitors need personal pages.
- **Read more:** [Chapter 13 · The page that woke up slowly](#atl-c13).

</details>

### 6 · Twelve requests a week

A firm of 300 people wants an app for training requests. Today a person writes an e-mail, a manager answers "yes", and one HR colleague keeps a list. There are 12 requests a week, and each takes her about 5 minutes. The app has a plan, a logo and a quote: two developers for four months. Somebody has already designed the "approved" animation, with confetti.

**Stop and choose:** serverless functions, no new system, or a small modular monolith?

<details><summary>Our pick, and why</summary>

- **Pick.** No new system. Use the form and the shared list that the office software already has.
- **Why.** 12 requests of 5 minutes make one hour a week. Four months for two people is more work than she'll do on this in ten years. No law and no large risk asks for more.
- **Not.** The app. After the four months it needs a home, a login, tests and an owner. As Tukaram says, "Who wakes up when the confetti breaks?"
- **First step.** Ask her what really annoys her. It's probably missing information. A form with five required fields solves that before lunch.
- **Look again when** there are more than 100 requests a week, or an auditor needs proof for each approval.
- **Read more:** [Build, buy or partner](#ea-build-buy) and [Chapter 19 · The morning of six clients](#atl-c19).

</details>

## Part B · Money, rules and proof

In this group, being right matters more than being quick. Often you must also prove it later.

### 7 · The claim that lives for ten weeks

An insurance company handles 9,000 claims a month. A claim lives for 3 to 10 weeks and moves between intake, assessment, documents and payment. There are 24 developers in 4 teams, one for each part, but only one shared release every quarter. The payment team finished a fix in April, and customers got it in July. The four parts use many of the same tables, and reports depend on them.

**Stop and choose:** service-based, microservices, or event sourcing for everything?

<details><summary>Our pick, and why</summary>

- **Pick.** Service-based: four big services, one for each team, first on one shared database. A workflow record holds the state of each claim.
- **Why.** Four teams need four separate releases, and that's exactly what they get. The shared data is real, so splitting the database now would be slow and risky. The load is small.
- **Not.** Microservices, perhaps 25 of them, each with its own database. A claim touches nearly all the data, so each screen would collect pieces from many places. 24 people can't carry that cost.
- **First step.** Give every table one owner among the four teams, and write it down. Then release payment on its own, because it hurts most.
- **Look again when** a change in a table forces two teams to release together more than once a month. Then give that service its own tables.
- **Read more:** [Chapter 4 · The house with inner walls](#atl-c04).

</details>

### 8 · Why did you say no in 2022?

A lender decides on 700 small loans a day. The rules change about 20 times a year. Now an auditor points at one refusal from four years ago and asks, "Which rule was this, and who approved the rule?" The team of 5 searches for three days. The rules are spread over screens, database procedures and one night job. By law, the lender must be able to explain each decision.

**Stop and choose:** a rules spreadsheet, hexagonal inside one application, or an AI agent that decides?

<details><summary>Our pick, and why</summary>

- **Pick.** Hexagonal inside one application. The loan rules sit in the middle as plain code. Screens, database and credit bureau connect through adapters.
- **Why.** The law asks for proof, so the rules need one home. With no database inside them, you can test hundreds of cases in seconds. You can also run an old rule version again on old data.
- **Not.** An AI agent that decides. It can give two answers to one case, and "the model felt so" won't satisfy an auditor. A model may help to read documents.
- **First step.** Save three things with each new decision: the inputs, the rule version and the reasons. For each version, note who approved it and from which day it counts. Do this before you move any code.
- **Look again when** explaining one old decision takes longer than 10 minutes.
- **Read more:** [Chapter 3 · One rule in four places](#atl-c03).

</details>

### 9 · Payday for 900 small firms

A young company sells payroll software to 900 small firms. The largest has 400 employees, most have fewer than 20. Six developers build and run it. In the last two days of each month, 70% of all the work arrives. A new sales manager promises every customer "your own private system", because it sounds safe. Each firm pays about as much as a few team lunches.

**Stop and choose:** one copy for each customer, multi-tenant and shared, or microservices?

<details><summary>Our pick, and why</summary>

- **Pick.** Multi-tenant and shared: one application, one database, a tenant key on every row, and a queue for pay runs.
- **Why.** The price for each firm is small, so the running cost must be small too. Six people can upgrade one system, not 900. Firms of this size won't disturb each other much, if the queue is fair.
- **Not.** 900 copies. If each upgrade takes only 10 minutes of attention, one release costs 150 hours. The privacy that customers want comes from strict row rules and tests.
- **First step.** Turn on row-level security, so the database itself refuses rows of another tenant. The application mustn't log in as a superuser or as the owner of the tables. PostgreSQL normally doesn't stop those two. Write a test that tries to break it.
- **Look again when** one firm causes more than 20% of the month-end work, or a customer pays enough for its own stamp.
- **Read more:** [Chapter 11 · The noisy neighbour upstairs](#atl-c11).

</details>

### 10 · Yoga videos and unpaid cards

A yoga video service has 14,000 subscribers, 3 price plans and 4 developers. Billing is a script that one developer wrote on a train. Now the team wants a real billing system: trials, refunds, tax in several countries, failed cards, price changes in the middle of a month. The estimate is "about six weeks". Everyone looks at the floor when they say it. The next teacher course must start in two months.

**Stop and choose:** your own billing service, a plug-in system for price plans, or a bought billing product?

<details><summary>Our pick, and why</summary>

- **Pick.** Buy a subscription billing product, and put one small adapter between it and your application.
- **Why.** Nobody subscribes because the invoices are special. Tax rules and card failures change without asking you. Four developers have a course to start.
- **Not.** Your own service. The first version is the easy tenth. Then come half refunds, currency rounding and a customer who changes plan twice in one day.
- **First step.** Write 15 ugly cases on cards, for example "refund after a price change". Try them in the test mode of two products. Ask who must pay the tax in each country: you or the supplier. Card numbers stay with the supplier; you keep only the list of who may watch what.
- **Look again when** the fees are larger than the full cost of a small team, or the product can't express your prices.
- **Read more:** [Build, buy or partner](#ea-build-buy) and [Chapter 18 · Moving the temple stone by stone](#atl-c18).

</details>

### 11 · The last evening of tax season

A company makes tax software for accountants. Most of the year is quiet. On the final day, 25,000 returns arrive, and each needs a 40-second check. The user waits for it, so pages time out. Then worried people press "Send" again, and again. The company is an official receiver, so the law asks one thing: did its site receive the return before midnight? Seven developers would like to sleep.

**Stop and choose:** web-queue-worker, a bigger web server, or a space-based system?

<details><summary>Our pick, and why</summary>

- **Pick.** Web-queue-worker. The site saves the return with its time, shows a receipt, and puts the check in a queue.
- **Why.** Receiving is urgent, checking isn't. The sum is friendly: 25,000 checks of 40 seconds are about 278 machine hours. Spread over 10 hours, that's 28 workers.
- **Not.** A bigger web server. It would still tie a visitor to a 40-second job, and one restart would lose every check that's running.
- **First step.** Separate "received" from "checked" on the screen and in the database. Make "Send" safe to press twice, with one key for each return. Save the return and its message together, with an [outbox](#messaging-outbox).
- **Look again when** the last check isn't finished by nine the next morning. First add workers. If that isn't enough, make the 40 seconds shorter.
- **Read more:** [Chapter 6 · Nine hundred films before Friday](#atl-c06).

</details>

### 12 · Forty-eight forms and one city

A city wants 48 paper forms online. Some are used 5 times a week, such as "permit for a street piano". School admission opens on one morning in May, and 40,000 parents come in the first hour. The digital team has 3 people. The rules are strict: every form must work for blind citizens, each submission needs proof, and records stay for 7 years. The first supplier offered one large platform and a two-year plan.

**Stop and choose:** a layered monolith, a free AI agent that asks questions, or static pages with serverless functions?

<details><summary>Our pick, and why</summary>

- **Pick.** Static form pages with serverless functions behind them. One shared function gives the receipt number and writes the unchangeable record.
- **Why.** The rules decide. Simple HTML is the easiest to make accessible and to check. Most forms sleep, and one morning in May is wild, so work that starts on demand fits. Three people have no servers to repair. A layered monolith comes a close second.
- **Not.** An AI agent in place of a form. The city must show exactly what a citizen was asked. A conversation that differs each time makes that hard.
- **First step.** Put one quiet form and its record online. Ask blind citizens to test it with a screen reader, and pay them for their time. Only then copy the pattern.
- **Look again when** forms share so many rules that one change touches more than 10 functions. Then join them into one application.
- **Read more:** [Chapter 6 · Nine hundred films before Friday](#atl-c06).

</details>

## Part C · Many buyers, many sellers, big days

Now the crowds arrive. Load, partners and team size begin to decide.

### 13 · The customer who is 62 percent

A supplier of office goods runs an ordering portal for 85 companies. One of them sends 62% of all orders. It's a supermarket group, and its new contract demands two things: no release during its stocktaking, and proof that others can't slow it down. The sales director says yes before he asks the 8 developers. A developer proposes to copy the code into a second project "just for them".

**Stop and choose:** a copy of the code, two stamps from one code base, or microservices?

<details><summary>Our pick, and why</summary>

- **Pick.** Two stamps from one code base. The large customer gets its own stamp. The other 84 share one, multi-tenant as before.
- **Why.** The contract asks for a separate release time and separate load, and a stamp gives both. The code stays one, so 8 people can still care for it. The price is a second system to watch and update, and this customer is large enough to pay for it.
- **Not.** A second code project. On day one it saves a week. After a year there are two products, and every repair is done twice or forgotten once.
- **First step.** Describe the whole environment as code and build a second, empty one. Put differences in settings, never in "if customer is X".
- **Look again when** you have more than about 5 stamps, or releasing one needs manual work.
- **Read more:** [Chapter 11 · The noisy neighbour upstairs](#atl-c11) and [Chapter 10 · The ship with twelve rooms](#atl-c10).

</details>

### 14 · Ten o'clock, 1.4 million people

A ticket company has about 45 huge sales a year. For the next one, 1.4 million people want 60,000 seats, all at 10:00. That's about 23 people for each seat. Last time, thousands clicked the same front-row seats, the database locked, and the singer apologised on television. There are 30 engineers and a serious budget. The contracts promise a full sale within 10 minutes. No seat may be sold twice.

**Stop and choose:** a bigger database, microservices, or space-based with a waiting room?

<details><summary>Our pick, and why</summary>

- **Pick.** Space-based for the seat map only, behind a waiting room. Each block of seats has one owner in memory, with a live copy on a second machine. The database follows a moment later, but a paid seat is saved at once. Payment stays ordinary.
- **Why.** 60,000 seats in 10 minutes are 100 a second, and for each one many people click and lose. Memory with one owner for each seat settles that without database locks. The waiting room lets people in at a speed you've tested.
- **Not.** Only a bigger database. Its size isn't the trouble. Everybody wants the same rows.
- **First step.** Build the waiting room first. It protects even the old system. Then test one block with 23 robots for each seat. A seat that nobody pays for must come back after a few minutes.
- **Look again when** the contracts allow an hour in place of 10 minutes. Then a waiting room and an ordinary database are enough, and far cheaper.
- **Read more:** [Chapter 9 · The kite festival with a million strings](#atl-c09).

</details>

### 15 · Hot soup, late courier

A food delivery company gets 2,400 orders in the busiest hour of Friday. When an order is placed, the kitchen, courier search, customer screen, invoice and loyalty points must all react. Six teams with 45 developers build these parts. Today the order service calls all five, one after another. When loyalty is slow, the kitchen starts late, and the soup arrives cold because of bonus points.

**Stop and choose:** event-driven, a layered monolith, or a chain of direct calls with longer time limits?

<details><summary>Our pick, and why</summary>

- **Pick.** Event-driven. The order service publishes "order placed", and each part reacts at its own speed. One small process keeps the order's state and watches the clock.
- **Why.** Many parts care about one fact, and most can be a little late. Soup can't. Teams also add new reactions without asking the order team.
- **Not.** Longer time limits. The kitchen would only wait even longer for the bonus points.
- **First step.** Take loyalty out of the chain first, because it's slow and not urgent. Give each event an identifier, so a double message does no harm. Set an alarm for "no courier after 4 minutes".
- **Look again when** nobody can say within one minute where an order is. Then the small process must lead more of the steps itself.
- **Read more:** [Chapter 8 · The parcel that heard everything](#atl-c08).

</details>

### 16 · Sixty hotels and 22 boxes

A hotel group has 60 hotels with 4,800 rooms, and 9 developers. Its own site and its travel partners all book in one system. Each booking first looks for a free room, and saves a moment later. Fourteen times a month, one room is sold twice, and two tired families meet at one door. The technical head brings a drawing of 22 services from a conference. Nachiket would have loved it, at least until Tuesday.

**Stop and choose:** microservices, a modular monolith, or an actor for each room?

<details><summary>Our pick, and why</summary>

- **Pick.** A modular monolith with modules for rooms, prices, bookings and partners. The database makes a double booking impossible, with a unique rule on room and night for all bookings that aren't cancelled.
- **Why.** The pain is correctness, and one transaction in one database solves it best. Nine people are one or two teams. 4,800 rooms are a small amount of data.
- **Not.** 22 services. "Hold the room" and "take the booking" would live in two places, so you'd rebuild a transaction by hand. Double bookings would grow, not shrink.
- **First step.** Look at last month's 14 cases. Add the unique rule, so that each partner gets a clear yes or no. A partner who sells without asking gets a fixed number of rooms.
- **Look again when** more than about 3 teams share the code, or one module needs a very different load.
- **Read more:** [Chapter 4 · The house with inner walls](#atl-c04).

</details>

### 17 · Thirty-four teams in one kitchen

A marketplace has 280 developers in 34 teams, and 8 million orders a month. All of them work in one application. A release happens every 5 weeks and takes a weekend. If one change fails, the work of all 34 teams is taken out again. The search team needs ten times more machines than the refund team, but both get the same. Good people leave, and in the last interview they all say "waiting".

**Stop and choose:** microservices, a modular monolith with stricter rules, or two large copies of the application?

<details><summary>Our pick, and why</summary>

- **Pick.** Microservices, cut by business area, taken out of the old application one by one. Each service has one owning team and its own data.
- **Why.** 34 teams must release alone, and the load of the parts differs a lot. This company can pay for a platform team, tracing and people on call.
- **Not.** Only stricter rules in the monolith. That's right for 30 developers. A few large companies manage it too, with strong tools. In 2023, GitHub wrote that over 1,000 engineers work on its one main application, with up to 20 releases a day. Here one release takes a weekend, so the release itself is the queue.
- **First step.** Build the road before the cars: one template with pipeline, logs and alarms. Then move search out, because it changes often and needs its own scale.
- **Look again when** a normal feature needs more than two services released together. Then a boundary is wrong, so merge the two.
- **Read more:** [Chapter 7 · Forty services, eleven people](#atl-c07).

</details>

### 18 · Seven windows on one desk

In a call centre, 650 people use 7 different tools. For each call they copy the customer number from window to window, about 40 times a shift. Seven teams build the tools, and two of these teams work for outside suppliers. Each has its own release plan. A manager wants one screen. The last try, a complete new front end by one team, was always three months behind the others.

**Stop and choose:** micro-frontends, one new single-page app, or a server-rendered site?

<details><summary>Our pick, and why</summary>

- **Pick.** Micro-frontends. A thin frame holds the login, the current customer and the layout. Each team delivers its own panel.
- **Why.** Seven teams, two of them outside, truly can't release together. The screen opens once in the morning, so a slower first load matters little. One shared "current customer" ends the copying.
- **Not.** One new app by one team. It would wait for seven others for ever, as the last one did. For a public shop we'd answer differently, because there each second of loading counts.
- **First step.** Build the frame with two panels, and agree on one message: "the customer has changed". Every panel shows the customer number, so nobody reads the data of the last caller. Fix one design kit and one framework version.
- **Look again when** the teams become three or fewer. Then one ordinary app is cheaper.
- **Read more:** [Chapter 13 · The page that woke up slowly](#atl-c13).

</details>

## Part D · Changing what already exists

Nobody starts with an empty page here. The old system pays the salaries, so you must be polite to it.

### 19 · The machine in the basement

A bank keeps 3 million accounts on a mainframe, a large central computer that has worked for 28 years. 31 other systems connect to it directly, each in its own way. The board wants a mobile app in 8 months. Someone proposes to replace the mainframe first. The two people who know it best smile, very kindly, and ask which decade he means.

**Stop and choose:** replace the core first, let the app call the mainframe directly, or an integration hub?

<details><summary>Our pick, and why</summary>

- **Pick.** An integration hub: a few clean APIs in front of the mainframe, a translator behind them, and a read copy of balances that follows each change.
- **Why.** The app is due in 8 months, and a core replacement needs years. The mainframe is correct and stable; its many direct links are the danger. The copy also protects it from people who check their balance ten times a day.
- **Not.** A direct call. It would be link number 32. The app would then know the mainframe's strange field names for ever.
- **First step.** Choose three questions the app needs, such as "show my balance". Build one API for each, and show how old the number is. A payment must always ask the mainframe itself, never the copy.
- **Look again when** the hub team has a waiting list longer than 3 weeks. Then let business teams own their APIs.
- **Read more:** [Chapter 12 · Eighty systems, one Friday](#atl-c12).

</details>

### 20 · Two companies, two of everything

Two furniture companies become one. Together they have 230 shops, two business systems, two customer lists and two canteens with different soup. The board wants "the best of both": a new platform, ready in three years. Both IT teams quietly prepare slides that show why their own system is better. Meanwhile, a customer with a voucher from one company can't use it in the other.

**Stop and choose:** keep one system and move the other company in, build a new platform, or connect both with an event bus for ever?

<details><summary>Our pick, and why</summary>

- **Pick.** Keep one of the two systems. Move the other company into it, region by region. A small bridge handles vouchers and customers for a while, and has an end date.
- **Why.** Both systems already sell furniture. The value of the merger comes from one price list and one stock, and it's worth more this year than in three.
- **Not.** The new platform. For three years you'd run three systems, and both old ones would still change. "The best of both" usually means the sum of all wishes.
- **First step.** Let a small group score both systems on ten real shop tasks. Decide in four weeks, and tell everybody. Then fix the voucher.
- **Look again when** more than about 10% of the shop tasks need a change in the kept system.
- **Read more:** [Chapter 18 · Moving the temple stone by stone](#atl-c18).

</details>

### 21 · The three corners without Wi-Fi

A warehouse has 35 hand scanners and 9,000 picks a day. In three corners, between tall metal shelves, the Wi-Fi disappears for a few seconds. The scanner app then forgets the scan, about 40 times a day. Workers walk to the coffee machine to scan a box again, because the signal is excellent there. A supplier offers a completely new offline system with full sync, ready in seven months.

**Stop and choose:** a local-first rebuild, an edge server in the building, or repair the Wi-Fi and add a small outbox?

<details><summary>Our pick, and why</summary>

- **Pick.** No new system. Ask a radio engineer to add access points, and put a small outbox into the scanner app. The outbox keeps a scan until the server confirms it.
- **Why.** The gaps are three corners and a few seconds, not days without signal. Stock is shared by all, so everybody wants the live number. Forty lost scans are a small, clear fault.
- **Not.** The local-first rebuild. Each scanner would have its own idea of the stock. You'd buy conflict rules to solve a problem that an antenna solves.
- **First step.** Walk through the building with a signal meter and mark the dead spots on a map. Give each scan its own identifier, so sending twice is safe.
- **Look again when** the outbox holds scans for more than 5 minutes on any normal day.
- **Read more:** [Chapter 14 · No signal in the valley](#atl-c14).

</details>

### 22 · A hundred and forty small changes

A factory group bought a business system (an ERP) nine years ago. Since then, consultants made 140 changes inside its core. Each one was small, and each one was somebody's wish. The last upgrade took 8 months, because every change had to be checked and repaired. The next version is due in a year, and support for the old one ends soon. One change prints a birthday poem on a delivery note.

**Stop and choose:** never upgrade again, write your own ERP, or a plug-in shape around a clean core?

<details><summary>Our pick, and why</summary>

- **Pick.** The plug-in shape. The bought core stays as delivered. What you truly need goes outside, through the official extension points, as small plug-ins with owners.
- **Why.** Upgrades must be cheap again, so the core and your wishes need different rhythms. Many of the 140 are probably dead. The supplier supports extension points, not surgery.
- **Not.** Your own ERP. You'd rebuild accounting, stock and tax to save the last few percent of wishes.
- **First step.** List all 140 with an owner, a use count and a reason. Drop every change that nobody used in a full year, year-end work included. Ask whether the standard way is good enough before you move one.
- **Look again when** a trial upgrade takes longer than 3 weeks.
- **Read more:** [Chapter 5 · The plug-in that ate the shop](#atl-c05).

</details>

### 23 · Two countries that say stay

A company sells an app for physiotherapy exercises in 5 countries. It runs in one place, with one database. Two of the countries now have a law: health data of their citizens must stay inside the border. The company has 9 months and 12 engineers. The first idea is a "country" column in the big table. The lawyer draws a map on a napkin and says, "A column isn't a border."

**Stop and choose:** a country column, a separate stamp for each legal area, or microservices for patient data?

<details><summary>Our pick, and why</summary>

- **Pick.** Deployment stamps from one code base: one in each of the two strict countries, and one for the other three. A tiny global directory knows only which stamp to use.
- **Why.** The law decides. A stamp keeps database, backups, logs and support tools inside the border. One code base keeps the work possible for 12 people.
- **Not.** The column. The rows would still sit abroad, and so would each backup and log line. Splitting into services doesn't answer the question "where?".
- **First step.** Follow one patient record through everything: e-mail, logs, error reports, analytics, support. Lopamudra puts a tag on each copy. Ask the lawyer about each one, and plan how the old copies and backups abroad are deleted.
- **Look again when** a new country costs more than 4 weeks of work to open.
- **Read more:** [Chapter 10 · The ship with twelve rooms](#atl-c10).

</details>

### 24 · The system from 2008

A water company sends bills to 410,000 homes with a system from 2008. It has 1,100 database procedures. Two people understand it, and one retires in 18 months. A complete rewrite was tried before, and stopped after two years with nothing in use. The management wants to try the same plan again, with a new name and a new logo. The bills must go out every month.

**Stop and choose:** a second full rewrite, move the old system to the cloud as it is, or replace it part by part?

<details><summary>Our pick, and why</summary>

- **Pick.** Replace it part by part, the strangler fig way. The new home is a modular monolith. A thin door in front sends each task to the old or the new side.
- **Why.** The bills can't stop, so there's no safe big day. Knowledge leaves in 18 months, so you must learn now. Each finished part is useful even if the project ends early.
- **Not.** The second full rewrite. The old rules would keep changing, and you'd again learn everything on the last day.
- **First step.** Take one part with a clear edge, for example meter readings. Run old and new side by side for two months and compare every result. Pay the retiring expert to explain each difference.
- **Look again when** no part has gone live for 4 months. Then the pieces are too big.
- **Read more:** [Chapter 18 · Moving the temple stone by stone](#atl-c18).

</details>

## What the 24 answers have in common

Put the answers side by side, and the same few forces return. This table shows them, with the shape that usually follows.

| Pattern of forces | Usual shape | Scenarios |
|---|---|---|
| A common need, few people, nothing special about you | Buy, use what's there, or build nothing | 1, 3, 6, 10, 20, 21 |
| One small team, and no part that needs its own release | One application: layered, slices or modules | 2, 4, 16 |
| Strict rules that must be explained later | Rules in the middle, record of each decision | 8, 12 |
| Many small customers who pay little | Multi-tenant and shared | 9 |
| A law or a contract that wants separation | Stamps from one code base | 13, 23 |
| Quiet for months, then a wild day | Queue and workers, functions, or static pages | 5, 11, 12 |
| Everybody wants the same few things in the same minute | A waiting room and state in memory | 14 |
| Several teams wait for one release | Service-based first; microservices when there are dozens of teams | 7, 17 |
| Several teams share one screen | Micro-frontends | 18 |
| One fact, many reactions | Event-driven with an owner for the whole journey | 15 |
| An old system that still earns the money | A hub, plug-ins, or part by part | 19, 22, 24 |

Three things stand out:

- **Team size decides more often than load.** Count the teams before you count the users.
- **The first step is nearly always small.** It often takes a week or less, and it's useful even if the plan changes.
- **No answer is pure.** Scenario 14 uses a costly shape for one seat map, and a plain one for the rest.

## Practise with your team

This exercise takes 45 minutes and needs four to eight people, paper and a clock. Bring a jar too, if you have one.

1. **Choose (5 minutes).** Take one scenario from this page that looks like your work. Read the situation aloud. Keep the answer closed.
2. **Alone (5 minutes).** Everybody writes down one shape and the two forces that decide. No talking, so the loudest voice doesn't win.
3. **Compare (10 minutes).** Put the papers on the table. Let the person with the rarest answer speak first.
4. **Change one number (10 minutes).** Make the team ten times larger, or the deadline half as long. Who changes their answer, and why?
5. **Open the answer (5 minutes).** Where do you disagree with us? Name the force.
6. **Your own system (10 minutes).** Write your real system as a situation of 60 words with four numbers. Add one line: "We look again when...".

Whoever says "it depends" and stops there puts one coin in the jar. If you finish the sentence, you pay nothing. Keep the 60 words from step 6. They're the first paragraph of a good [decision record](#ea-adr-rfc).

## Key takeaways

- Read the forces first: people, money, rules, load, and what already exists.
- Ask "can we buy it or live without it?" before you draw a single box.
- One good application carries most businesses for a long time.
- Pay for a costly shape only in the place where the pain is.
- When a law decides, ask where every copy of the data goes, including logs and backups.
- Change old systems in small, useful parts, and compare old with new.
- Write down the sign that would change your mind, with a number.

## What next?

- Go on with [Scenario bank 2 · Data, devices, games, tools and AI](#atl-scenarios-2).
- Compare the shapes on one page each: [the Atlas cards](#atl-cards).
- Learn the full method for choosing: [Chapter 19 · The morning of six clients](#atl-c19).
- See the whole course: [the map of the Atlas](#atl-story).

Two questions for your team:

1. Which scenario is closest to the system you work on today, and which number is different?
2. What do you run today that you could stop, and who would notice?

## Sources

The situations and their numbers are made up. These pages stand behind the shapes in the answers.

- Azure Architecture Center, architecture styles: https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/
- Web-queue-worker style: https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/web-queue-worker
- Martin Fowler, MonolithFirst: https://martinfowler.com/bliki/MonolithFirst.html
- Jimmy Bogard, vertical slice architecture: https://www.jimmybogard.com/vertical-slice-architecture/
- Deployment stamps pattern: https://learn.microsoft.com/azure/architecture/patterns/deployment-stamp
- Tenancy models: https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/tenancy-models
- GitHub, its large Rails application (2023): https://github.blog/engineering/architecture-optimization/building-github-with-ruby-and-rails/
- Data in memory, saved to a database later: https://docs.gigaspaces.com/16.3/overview/the-in-memory-data-grid.html
- Space-based architecture: https://docs.gigaspaces.com/16.3/overview/space-based-architecture.html
- Rendering on the web: https://web.dev/articles/rendering-on-the-web
- Enterprise application integration: https://www.ibm.com/think/topics/enterprise-application-integration
- DORA, loosely coupled teams: https://dora.dev/capabilities/loosely-coupled-teams/
