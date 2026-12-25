---
title: Chapter 2 · Breaking the monolith
track: Services
date: 2026-12-01
summary: How SwiftBite went from one tangled codebase to a modular monolith, and then to its first real services. It uses Domain-Driven Design, Conway's Law and the Strangler Fig pattern on Azure, and looks honestly at what microservices really cost.
---

"Let's just split it into microservices!" People say this to help, usually at the end of a very bad week. Often it makes the next week worse. After this page, you can find the right places to cut and tidy up one codebase along them. Then you can move one service out while the old system keeps running, and say what it costs.

## Learning objectives

After reading this page, you'll be able to:

- Find natural boundaries in a business
- Explain what a modular monolith is
- Move one service out while the old system keeps running
- Judge whether microservices are worth their cost

## In short

You do not "rewrite into microservices". Do it in three steps:

1. **Find the seams** in your business (the natural places to cut). Domain-Driven Design helps with this.
2. **Tidy the monolith along those seams.** This gives you a modular monolith.
3. Only then **move out one service at a time**, while the old system keeps running. This is called the Strangler Fig.

Microservices let teams work alone and let you scale only the busy parts. You pay for this with network failures, harder data, more operations work and more things to understand. Pay only when the benefit is worth it.

> **Related tracks:** [Databases in Depth: Ch 9 · Zero-downtime schema changes with expand and contract](#db-schema-migrations);
> [Data Engineering: Ch 2 · Connecting operational databases safely: watermarks, CDC and integration runtimes](#de-oltp-ingestion).

## Words you need

| Word | Simple meaning |
|---|---|
| Seam | A natural place where you can cut the system |
| Domain | The business area that the software serves |
| Bounded context | An area where each word has one exact meaning |
| Module | A part of the code with a clear wall around it |
| Contract | The agreed shape of data or calls between two parts |
| Schema | A named group of tables inside a database |
| Extract | Move a module out into its own service |
| Facade | A front piece that sends each request to the old or new system |
| Event | A message that says "this thing happened" |
| Fallback | What you do instead when something fails |
| Coupling | How much one part depends on another part |
| Rollback | Going back to the old version |
| Canary | Send a small share of traffic to the new version first |

## The crisis

It is the end of **year 1**. SwiftBite has **500,000 users**, three cities and **40 engineers** in six teams. Meera's monolith, `SwiftBite.Web`, saved the company in [Chapter 1](#services-monolith). Now everybody complains about it at lunch.

**Monday, 09:12.** Amit now leads the Ordering team. He opens his pull request (his code changes for review). GitHub says: **"This branch has 47 conflicts."** Three teams changed `OrderService.cs` over the weekend. Promotions added discount code. Delivery added an ETA (arrival time) field. Payments added a refund flag.

**Monday, 11:40.** The CI build (the automatic build and test) finishes. It took **50 minutes**. There are 9,000 tests, and 300 of them are flaky (they sometimes fail for no real reason). Somebody clicks "re-run" for the third time.

**Tuesday, 18:55.** The Promotions team releases a "Buy one, get one free" offer. It has a small bug. When the cart has a free item, a loop divides by the item price.

A free item has a price of zero, so the code throws `DivideByZeroException`. The bug is in the **checkout path**, because `CheckoutController` calculates the offers.

For **38 minutes**, nobody in Lakeview can place an order. Geeta tries to order biryani from Spice Route Kitchen. She sees a loading symbol that never stops, and she gives up. The Delivery team gets an alert call, although they did nothing with promotions. The Payments team gets one too. Everybody does.

At 19:04 Amit is waiting in a food queue when his phone shows the third alert: "Checkout error rate, 100%." He has not changed checkout for a week. In the incident chat, the Promotions engineer writes a very honest message: "I think it's me. I only changed the coupon loop." One loop affected every customer in the city, because the codebase allowed it. That is the real bug, not the loop.

**Wednesday, 10:00.** The post-mortem (the review after a failure). Anita joined last month as Head of Engineering. She writes three sentences on the whiteboard:

> 1. One team's bug broke everybody's feature.
> 2. Six teams wait for one 50-minute build and one shared release.
> 3. We cannot scale menu browsing (busy) without also scaling checkout (quiet) and the partner portal (very small).

Then she asks you, the founding architect: "Everybody keeps saying 'microservices'. Is that the answer?"

You breathe in. "Maybe. But if we cut this codebase into services **today**, we get the same mess, with network calls in the middle. First we need to know **where to cut**."

That is the subject of this chapter.

## The concept in plain English

> [!TIP]
> Draw clean boundaries inside one codebase first. A wrong boundary is much cheaper to fix there.

### The architecture spectrum: it's not monolith OR microservices

**In plain English:** an architecture style answers two questions. How many pieces can you deploy (release) separately? Who owns which data? With more pieces, teams do not have to wait for each other. But there are more places where things can break.

Many people think there are only two choices. In fact there is a **range**. Each step to the right gives more independence and costs more complexity.

> **Aha!** Think about where a family lives:
>
> - A **monolith** is everyone in one big house.
> - A **modular monolith** is the same house with proper rooms and locked doors.
> - **SOA** is a block of flats with one shared helper who handles all the post and has too much to do.
> - **Microservices** are separate houses on one street, each with its own front door, bills and water pipes.
> - **Serverless functions** are hotel rooms. You pay only when someone sleeps there, but you do not choose the furniture.

With a real house, you rarely move back. In software you can. You can move one part of the code into its own "house" and move it back later.

```mermaid
flowchart TB
  M["Monolith<br/>one codebase, one deploy, one database"]
  MM["Modular monolith<br/>one deploy, strict internal modules"]
  SOA["Service-oriented architecture<br/>shared services plus an enterprise service bus"]
  MS["Microservices<br/>small, independently deployable services<br/>each owns its data"]
  SL["Serverless and functions<br/>event-triggered units, pay per execution"]
  M --> MM --> SOA --> MS --> SL
```

Anita looks at the line from left to right. "And at the end, we're all on the right side?"

"No," you say. "Every part finds its own place. Payments may never leave the big house."

"So 'we do microservices' is the wrong sentence."

"It's a sentence about one part. You have to say which one."

SwiftBite is never at only one point. At launch it is a monolith. By year 2, Notifications and Delivery tracking are services, but Payments is still a module. By year 5 it runs 8 services for about 120 engineers. You choose for each part, not for the whole company.

> **Boundary check:** the range measures how separate the deploys and data are, not how good the code is. A well-organised monolith is better than badly cut microservices in everything except separate deploys. Moving to the right is cheap to start and expensive to undo.

### A quick history lesson: what SOA got right and wrong

In the 2000s, large companies tried **Service-Oriented Architecture (SOA)**. The ideas were good: split the business into services, connect them with contracts, and use the same abilities across the company.

The way they built it often went wrong:

| What SOA got right | What SOA got wrong |
|---|---|
| Business abilities as services | A central **Enterprise Service Bus (ESB)** (a shared layer that passes all messages) that became "smart": routing, changing data and business rules were all inside it |
| Contracts between services | Large, complex contracts (WSDL/SOAP files) owned by one central team |
| Reuse across the company | "Reuse" meant one shared Customer service that 40 teams used and nobody could change |
| Rules and control | A committee that took weeks to approve one field |

**Microservices** kept SOA's good ideas and reversed the bad ones:

- **smart endpoints, dumb pipes:** the broker (message server) only moves messages, and the logic is in the services;
- **data is not kept in one central place**;
- **small teams own a service from start to end**.

**The everyday example:** the SOA bus was like a wedding planner. He started by booking the food company. In the end he was changing the menu, the seating plan and the wedding promises. "Smart endpoints, dumb pipes" is like the post office. It carries closed envelopes and never changes the letters.

> **Watch out!** On Azure you can build an ESB again by accident. Suppose your API Management policies (rules on the gateway) start to hold business rules, such as "if the customer is gold tier, add a 10% discount". Then you have built a smart pipe. Keep gateways for shared technical jobs: auth (login checks), rate limits and routing. Business rules stay in services.

> **Boundary check:** a rule in the pipe works only for traffic that goes through that pipe. If an office job calls Ordering directly, the gold-tier discount disappears without any message. It is fine to change data formats in the middle when you connect bought systems that you cannot change. It is not fine to put **your own** business rules there.

### Comparing every architecture style

Start with the last column and look for your own team. For example, SwiftBite has 40 engineers now, so its row is the second one.

| Style | Deploy unit | Data | Team independence | Operational cost | Best when |
|---|---|---|---|---|---|
| **Monolith** | One app | One shared DB | Low: everyone shares one release | Lowest | New product, small team, business not yet clear |
| **Modular monolith** | One app | One DB, one schema per module | Medium: clear owners, shared release | Low | 10–60 engineers, business becoming clear |
| **SOA (ESB)** | Several large services | Often shared | Medium, but the central bus team slows everyone | High | Connecting many old company systems |
| **Microservices** | Many small services | One database per service | High: each team releases alone | High | Many teams, very different scaling needs, strong DevOps (build and run skills) |
| **Serverless / functions** | Functions | Usually outside data stores | High for small units | Low with little traffic, harder with much traffic | Connecting things on events, sudden bursts of work, background jobs |

> **Boundary check:** each cell is only a general trend. "Low operational cost" for serverless is true when traffic is low or comes in bursts. With high, steady traffic it can be the opposite, as [Chapter 8](#services-compute) shows.

### Domain-Driven Design, made simple

Before you can split anything, you need to know **where the natural seams are**. **Domain-Driven Design (DDD)**, from Eric Evans' 2003 book, helps with this. Forget the difficult words for now. DDD is mainly five ideas.

**In plain English:** let the business decide how you divide the software, not the database tables. Listen to how people talk about their work. See where a word changes its meaning, and put a boundary there.

**The everyday example:** in a hospital, "discharge" has three meanings. On the ward it means the bed is free. In the pharmacy it means medicines to take home.

In billing it means close the visit and send the bill. One shared "Discharge" form would be twelve pages long. Each department has its own form, and they share a few facts: patient, time and visit number.

#### 1. Ubiquitous language: say the same word, mean the same thing

At SwiftBite, the word **"order"** meant different things to different people:
- For the **customer app** team, an order is a cart that is paid for.
- For the **Delivery** team, an order is a job for a rider: collect and deliver.
- For **Spice Route Kitchen**, an order is a paper slip from the kitchen printer.
- For **Finance**, an order is one line in the daily payment report.

One `Order` class that tries to be all four grows to 87 properties, and every team changes it. **That is why Amit had 47 merge conflicts.**

DDD says: **each part of the business gets its own model and its own words**. Inside that part, the words are exact, and developers and business people use them in the same way.

> **Aha!** The `Order` class with 87 properties is not a coding problem. It is a **language** problem. Four meanings were pushed into one word.

**Edge case: the words change over time.** When Finance starts to say "payout" and not "settlement", change the name in the code too. The class with 87 properties started when code names moved away from business words.

#### 2. Subdomains: core, supporting and generic

Not every part of the business needs the same care. For example, nobody chooses SwiftBite because of its text messages. They choose it because the food comes quickly.

| Subdomain type | Meaning | SwiftBite example | Strategy |
|---|---|---|---|
| **Core** | Where you win or lose against other companies | Dispatch (matching riders to orders quickly), the ordering experience | Build it yourself, with your best engineers and most care |
| **Supporting** | Needed and special to you, but not what makes you better | Partner Portal, Promotions | Build it simply, or change something that already exists |
| **Generic** | Every company needs it; already solved | Payment processing, email and SMS sending, identity (login) | Buy it or use a platform: PayFlow, an email and SMS provider, Entra External ID |

**Edge cases and exceptions:**

- **The core can move.** Other companies may become as fast at dispatch. Then the competition may move to restaurant tools or loyalty rewards. Check the list every year and move your best engineers with it.
- **Generic does not mean careless.** Payments is generic, but it is the most dangerous module in the scorecard below. Buying saves building work. You still need an anti-corruption layer (a translator), idempotency (safe repeats) and reconciliation (checking that records match).

#### 3. Bounded contexts: the fences around a model

A **bounded context** is a boundary. Inside it, one model and one set of words apply. Inside the **Delivery** context, "order" means a delivery job with a pickup point and a drop point.

Inside **Ordering**, it means items, prices and status. These are two different classes, and later two different databases, with a clear translation between them.

> **Aha!** A bounded context is the best first guess for a **service boundary**. Not every context must become its own service. But a service should almost never cover two contexts.

> **Boundary check:** a bounded context is a boundary of **language**. It is not automatically a boundary for deploys, databases or teams. Two contexts can be modules in one process, as in SwiftBite's phase 1. But one context must never be **split** between two teams that each change half of it.

#### 4. Aggregates: the unit you change in one go

Inside a context, an **aggregate** is a group of objects that you always change together. One main object, the root, protects them. `Order` with its `OrderLines` is an aggregate in Ordering.

The rule: **one transaction changes one aggregate.** If you need to change an Order and a Rider in one transaction, they are probably in different contexts. Then they must talk through events (see [Chapter 5](#services-resilience)).

**A worked example:** Geeta places ORD-7781 with a coupon that can be used one more time. The use count is in the `Coupon` aggregate in Promotions, not in Ordering's `Order`. In the monolith, one transaction could save the order and reduce the count. When Promotions has its own database, this is not possible. So:

1. Promotions **reserves** the use.
2. Ordering saves the order.
3. Later, an event confirms the reservation or cancels it.

That is two aggregates, two transactions and one business result.

**Edge cases and exceptions:**

- **The giant aggregate.** If `Restaurant` is the root of every menu item, one price change locks the whole menu while customers are reading it. Keep aggregates small and point to other aggregates by ID.
- **Two changes at once.** If two people change one aggregate at the same time, you need optimistic concurrency (a row version number). Without it, the last save wins and nobody is told.

> 🔗 **Deep dive:** [Design Patterns · Ch 2 · Modular monolith and DDD — Pattern: Aggregates](#dp-modular-monolith-ddd/h-pattern-aggregates).

#### 5. Context mapping: how the fences talk to each other

Contexts have relationships with each other. DDD gives the common ones names, and the names help teams agree.

| Pattern | Plain English | SwiftBite example |
|---|---|---|
| **Customer–supplier** | The needs of the team that receives shape the API of the team that provides | Delivery (customer) asks Ordering (supplier) for a "ready for pickup" event |
| **Conformist** | The receiving side just accepts what the other side gives | SwiftBite accepts PayFlow's API; PayFlow will not change it for us |
| **Anti-corruption layer (ACL)** | A translator that protects your model from someone else's messy model | A `PayFlowAdapter` turns PayFlow's 40-field answer into a clean `PaymentResult` |
| **Shared kernel** | Two teams share a small piece of model and must agree on every change | Ordering and Payments share a `Money` type library |
| **Published language** | A well-documented shared format that anyone can use | The `OrderPlaced` event schema (its field list), published in the event catalogue |
| **Open host service** | A public, general API for many users | The Partner API that restaurant billing (POS) systems use |
| **Separate ways** | No connection at all; copy the data and do not link | The marketing website has its own small restaurant list |

Here are the same relationships, drawn as SwiftBite's context map:

```mermaid
flowchart TB
  ord["Ordering"]
  del["Delivery"]
  evt["OrderPlaced event schema<br/>in the event catalogue"]
  pf["PayFlow API<br/>SwiftBite conforms to it"]
  subgraph PAYCTX["Payments context"]
    acl["PayFlowAdapter<br/>anti-corruption layer"]
    pay["Payments"]
  end
  papi["Partner API<br/>open host service"]
  pos["Restaurants' POS systems"]
  cat["Catalog"]
  mkt["Marketing website<br/>its own tiny restaurant list"]
  ord -->|"customer-supplier<br/>ready for pickup event"| del
  ord ---|"shared kernel<br/>Money type"| pay
  pf -->|"40-field response"| acl
  acl -->|"clean PaymentResult"| pay
  ord -->|"published language"| evt
  papi -->|"used by"| pos
  cat -.->|"separate ways<br/>duplicated, not integrated"| mkt
```

> **Watch out!** A **shared kernel** sounds friendly, but it often grows and ties teams together. Keep it very small (value types like `Money` and `Address`), version it, and never put business logic in it.

**Edge case:** being a conformist is fine until it hurts. PayFlow renames some fields in a new API version. If your code uses PayFlow's types everywhere, it breaks everywhere. With the ACL, only `PayFlowAdapter` changes.

> **Mini-challenge:** Promotions wants "free delivery for gold members". Delivery fees are in Delivery. The member level is in Customer Accounts. A developer suggests adding `IsGoldMember` to Delivery's `DeliveryJob` and reading the Accounts tables directly. What is wrong, and what is cleaner?

<details><summary>Answer</summary>

Delivery would read another context's tables with no agreed relationship. That makes a shared database by accident. A cleaner way: Accounts publishes `MembershipTierChanged` (a published language), and Delivery keeps its own small copy of each customer's level.

Or Ordering sends "fee waived: gold member" in the delivery request (customer–supplier). Delivery gets a reason for the free fee, not a copy of the Accounts model.

</details>

### Event storming: how SwiftBite found its seams

Anita books a big room for a whole day. There is a 6-metre roll of paper on the wall and piles of sticky notes on the table. In the room are developers, a product manager, a support lead, someone from Finance, and Sonu. Sonu is a rider who agreed to come for free pizza.

This is **event storming**, a type of workshop created by Alberto Brandolini. The rules are simple.

**The everyday example:** it is like telling the story of a wedding day from everyone's photos. The cook's photos show only the kitchen, the music player's only the dance floor. Put them all in time order and the "departments" of the day become clear.

Photos are facts. A sticky note is only an opinion, until someone who does the work corrects it.


1. **Orange notes: domain events** (things that happened), written in the past tense. "Order placed." "Payment captured." "Rider assigned." "Food picked up." "Order delivered." "Refund issued." Everybody writes and nobody removes anything, for 30 minutes.
2. **Put them in time order**, from left to right.
3. **Blue notes: commands** (requests to do something) that cause events. "Place order" → "Order placed".
4. **Yellow notes: actors** (who does it). Customer, restaurant, rider, support agent.
5. **Pink notes: hotspots.** Problems, disagreements and questions. "What happens if the restaurant rejects the order after payment?" got four pink notes.
6. **Draw the boundaries.** Draw a line where the words change their meaning, or where a different group of people cares.

By 16:00, the wall shows clear groups:

```mermaid
flowchart TB
  subgraph CORE["Core subdomains"]
    ORD["Ordering<br/>cart, checkout, order status"]
    DEL["Delivery<br/>dispatch, rider tracking, ETA"]
  end
  subgraph SUP["Supporting subdomains"]
    CAT["Catalog<br/>restaurants, menus, availability"]
    PRO["Promotions<br/>coupons, campaigns"]
    PP["Partner Portal<br/>restaurant onboarding, payouts view"]
  end
  subgraph GEN["Generic subdomains"]
    PAY["Payments<br/>wraps PayFlow"]
    ACC["Customer Accounts<br/>sign-in, profile"]
    NOT["Notifications<br/>push, SMS, email"]
  end
  ORD -- "OrderPlaced" --> DEL
  ORD -- "PaymentRequested" --> PAY
  PRO -- "discount rules" --> ORD
  CAT -- "menu snapshot" --> ORD
  DEL -- "RiderAssigned, OrderDelivered" --> NOT
```

> **Try this yourself:** Choose one feature of a system you work on. Write every business event you can think of, in the past tense, on sticky notes (or a whiteboard app). Put them in time order. Draw lines where the words change. You have done a small event storm.

> **Aha!** Sonu the rider told them something that no engineer knew: "When I arrive and the food is not ready, I wait. You do not pay me for waiting."
> This became a new event, **"Rider waiting at restaurant"**, and later a whole feature. Event storming finds **business** facts, not only service boundaries.

> **Boundary check:** event storming finds **possible** boundaries and the problems worth discussing. It does not give you data models or APIs. The people who do the real work must be in the room. If only developers write on the wall, they mostly draw the database tables again.

**Edge cases and exceptions:**

- **Events that only say "changed".** "Order updated" hides the meaning. Ask "updated how, and why?" until you get "Delivery address changed".
- **Too large a topic.** A workshop on "all of SwiftBite" gives you a wall full of notes. A workshop on "from basket to the customer's door" gives you boundaries. Start with one journey.

### Conway's Law: your architecture will copy your org chart

In 1967, Melvin Conway observed:

> "Organizations which design systems are constrained to produce designs which are copies of the communication structures of these organizations."

**In plain English:** software copies who talks to whom. Teams that rarely talk build parts that meet at a small, formal interface. One team that does everything writes code with no interfaces inside it.

**The everyday example:** a restaurant kitchen. The sweets cook and the grill cook share the serving counter, not a cutting board. So the menu has separate courses that each cook can own.

At SwiftBite, six teams changed one codebase, so the code of all six was mixed together everywhere. If you want six independent services, you need **six teams that can work alone**. The opposite is also true. If you create services but one team changes everything, you get a tangled distributed system.

The **Inverse Conway Manoeuvre** means: create the team structure that you want, and the architecture will follow. For example, if you want a separate Delivery service, first give Delivery its own team.

The book *Team Topologies* (Matthew Skelton and Manuel Pais) gives useful names:

| Team type | Job | SwiftBite example |
|---|---|---|
| **Stream-aligned** | Owns one part of business value from start to end | Ordering team, Delivery team, Catalog team |
| **Platform** | Builds the ready-made tools and path that other teams use | Ritu's platform team (from [Chapter 4](#services-observability)): CI/CD templates, observability, Container Apps environments |
| **Enabling** | Teaches teams new skills, for a limited time | An "event-driven group" that helps teams start using Service Bus |
| **Complicated subsystem** | Owns something that needs deep expert knowledge | The team for the algorithm (calculation method) that assigns riders |

> **Boundary check:** Conway's Law is a strong trend, not a law of physics. The Inverse Conway Manoeuvre is a reorganisation: you change people's jobs, not just boxes on a chart. One team that owns several services is fine. One service with three owner teams is a warning sign.

> **Aha!** "Microservices" is a decision about **people and teams** as much as about technology. If you have one team of eight people, you almost certainly do not need 15 services.

### Who owns each service: the service catalogue

With one application, everyone knows whom to ask. With fifteen services, nobody does. At 2 a.m. an alert fires for a service, and the team loses twenty minutes finding its owner.

A **service catalogue** is one list of every service and the team that answers for it. **Ownership** means that one team changes it, releases it, watches it and takes the alerts.

**The everyday example:** a block of flats has a board in the hall with a name beside each meter. When water comes through the ceiling, you don't knock on every door.

Set it up in this order:

1. **Give each service exactly one owning team.** Not a person, because people move.
2. **Keep a small record next to the code.** It changes in the same pull request as the code.
3. **Collect the records into one searchable list.** Tools such as Backstage do this. Azure API Center can list your APIs.
4. **Check it automatically.** A pipeline fails when a new service has no record.
5. **Use it.** Alerts, cost reports and security findings go to the owner named there.

The table shows what a useful record holds.

| Field | Question it answers | SwiftBite example |
|---|---|---|
| Owner | Who decides and who fixes? | Delivery team |
| On-call | Whom do you wake? | Delivery on-call rota |
| Importance | How fast must you react? | Checkout stops without it |
| Provides | Which APIs and events does it offer? | `RiderAssigned` event |
| Depends on | What can take it down? | Ordering API, Service Bus |
| Runbook | What do you try first? | Link to the steps |

This short file shows one record in the style that Backstage reads. Shape only: check the current docs.

```yaml
apiVersion: backstage.io/v1alpha1
kind: Component
metadata:
  name: delivery
  description: Assigns riders and tracks deliveries
spec:
  type: service
  lifecycle: production
  owner: team-delivery
```

**When to use it:** as soon as you have a few services and more than one team. **When not to:** one team with one monolith needs a README file, not a portal. Start with files in Git before you run a new tool.

A catalogue also shows design problems. If one team owns eight services that always change together, you may want fewer services. If nobody will own a service, ask whether to merge or remove it.

> **Watch out!** The common mistake is a spreadsheet that someone fills in once. After one reorganisation it's wrong, and people stop trusting it. Keep the record beside the code, and let a check find missing or old owners.

## Monolith vs microservices

### How the "one team breaks everybody" problem plays out

**The everyday example:** a row of houses with one shared fuse box, compared with houses that each have their own. With one box, a neighbour's broken kettle turns off the lights in every house. But your lights still go out if you get your power from the neighbour, through a long cable.

A checkout that **cannot continue without** Promotions, and waits for it, has that cable.

| Concern | In the monolith | In microservices |
|---|---|---|
| **A bug in Promotions** | Runs in the same process as checkout; an uncaught error or a memory leak (memory use that keeps growing) stops everything | Runs in its own process; checkout can call it with a timeout and **fall back** to "no discount" if it fails |
| **Releasing a change** | One shared release; everyone waits for the slowest team | Each team releases its service when it is ready |
| **Build time** | 50 minutes; every change builds everything | Each service builds in minutes |
| **Scaling** | Scale the whole app, even the quiet parts | Scale menu browsing 10x, keep the Partner Portal at 2 instances |
| **Merge conflicts** | All the time, in shared classes | Rare; each team has its own repo or folder |
| **A call between features** | A method call in memory: nanoseconds, never fails by itself | A network call: milliseconds, **can fail, time out, or arrive twice** |
| **A transaction across features** | One database transaction, ACID, easy | Sagas (steps with undo steps) and data that agrees later (see [Chapter 5](#services-resilience)) |
| **Debugging** | One stack trace | You need distributed tracing (following one request across services) (see [Chapter 4](#services-observability)) |
| **Moving a boundary** | Move a class, finished | Change two APIs, plan the versions together, move data |

> **Aha!** Look at the last four rows. Microservices do not remove complexity. They **move** it from inside the code to the network. Inside the code, your compiler helps you. On the network, nothing helps unless you build it.

**Tuesday 18:55 again, in three different situations:**

| World | What the BOGO bug does |
|---|---|
| Monolith, no fallback (what happened) | Every checkout fails for 38 minutes |
| Microservices, no timeout or fallback | Promotions returns a 500 error and checkout passes it on: the same outage, plus a network step |
| Either one, with the rule "Promotions may not break checkout" | The code catches the error, and orders continue without the discount |

The protection comes from **the rule and the fallback**, not from how you deploy. Separate processes make it stronger, because a memory leak cannot cross them. But they do not create it.

> **Boundary check:** separate processes stop crashes from spreading. They do not stop problems with **shared resources** or **bad data**. A very heavy Promotions query on a shared database still slows checkout (the crisis in [Chapter 3](#services-data)). A bug that returns a 100% discount crosses any boundary. Check the data where it arrives: a discount can never be more than the subtotal.

### The middle path: the modular monolith

This is what most successful teams do, and what SwiftBite did next: **first put modules inside the monolith.**

A **modular monolith** is still one app that you deploy. But inside it, each bounded context is a **module** with strict boundaries:
- Each module has its **own folder or projects** and its own public API (an interface or a set of commands). Everything else is `internal` (hidden from other modules).
- Modules **never touch each other's database tables**. Each module gets its own **schema** in the shared Azure SQL database (`ordering.*`, `catalog.*`, `promotions.*`).
- Modules talk through their **public interface** or **in-process events** (messages inside one program). They never reach into each other's classes.
- **Architecture tests** stop the build if someone breaks a rule.

"So we work for months, and at the end it's still one app?" asks Meera.

"One app with walls," you say. "You get clear owners and clear seams, and no network between them. That's most of the **design** gain, with none of the **network** costs."

"And when one part really has to leave?"

"Then the place to cut is already there."

Amit has 47 conflicts on his screen. "Can we start with my wall?" he asks. For example, when Promotions changes how it counts a coupon, Ordering shouldn't even notice.

**The everyday example:** one office building where each team has its own floor and door card. Everyone shares the lifts and the fire alarm (one process, one deploy), but nobody opens another team's files.

> **Boundary check:** a modular monolith makes the **design** independent, not the **running system**. One process means one memory area and one unit to scale. A memory leak in any module restarts all of them. If your problem is at run time, modules alone will not fix it.

**Edge cases and exceptions:**

- **Reports want to join everything.** Give them a read model (a copy shaped for reading) that module events keep up to date. Or give them a read-only replica ([Chapter 3](#services-data)).
- **In-process events are lost in a crash.** A message system in memory forgets events if the process stops after the save but before sending. If the event matters, write it to an outbox table (a "to be sent" table) in the same transaction ([Chapter 5 · The transactional outbox](#services-resilience/h-the-transactional-outbox-the-dual-write-trap)).

> **Mini-challenge:** a Promotions developer adds a cache that keeps every offer's eligible customers in memory. On Friday night the App Service instance runs out of memory and restarts. Did the module boundary protect checkout? What would protect it?

<details><summary>Answer</summary>

No. Modules share one process, so a memory problem in one module restarts all of them. Boundaries protect the design, not the running system.

These things help: memory limits and load tests in CI, and enough instances that one restart is not an outage. If Promotions keeps needing very different resources, that is a real reason to move it out.

</details>

## The Azure solution

SwiftBite's plan has three phases, and the Azure parts arrive step by step.

```mermaid
flowchart TB
  subgraph P1["Phase 1 · Modular monolith"]
    A1["SwiftBite.Web on App Service<br/>modules: Ordering, Catalog, Promotions,<br/>Payments, Delivery, Notifications, Accounts"]
    A2["Azure SQL<br/>one schema per module"]
    A1 --> A2
  end
  subgraph P2["Phase 2 · Strangler Fig"]
    B1["Azure Front Door<br/>routes paths"]
    B2["Monolith on App Service"]
    B3["Notifications service<br/>Container Apps"]
    B4["Delivery Tracking service<br/>Container Apps"]
    B1 --> B2
    B1 --> B4
    B2 -- "events via Service Bus" --> B3
  end
  subgraph P3["Phase 3 · Services own their data"]
    C1["Each service has its own store<br/>see Chapter 3"]
  end
  P1 --> P2 --> P3
```

### Step 1: build the modular monolith in .NET

This is the solution structure that you and Meera agreed on:

```text
src/
  SwiftBite.Host/
    # ASP.NET Core entry point, wires modules together
  Modules/
    Ordering/
      SwiftBite.Ordering.Contracts/
        # PUBLIC: commands, queries,
        # integration events, DTOs
      SwiftBite.Ordering/
        # INTERNAL: domain, handlers, EF Core DbContext
    Catalog/
      SwiftBite.Catalog.Contracts/
      SwiftBite.Catalog/
    Promotions/
      SwiftBite.Promotions.Contracts/
      SwiftBite.Promotions/
    ...
  BuildingBlocks/
    SwiftBite.SharedKernel/
      # Money, Address, Result<T>: tiny, no business logic
tests/
  SwiftBite.ArchitectureTests/
```

**The rule:** a module may use **only another module's `.Contracts` project**, never its main code project.

Each module registers itself and offers a small public surface. Everything else is `internal`:

```csharp
// SwiftBite.Promotions/PromotionsModule.cs  (shape only — check names against the package version you install)
namespace SwiftBite.Promotions;

public static class PromotionsModule
{
    public static IServiceCollection AddPromotionsModule(this IServiceCollection services, IConfiguration config)
    {
        services.AddDbContext<PromotionsDbContext>(o =>
            o.UseSqlServer(config.GetConnectionString("SwiftBite"),
                sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "promotions")));

        // The ONLY thing other modules can use:
        services.AddScoped<IDiscountCalculator, DiscountCalculator>();
        return services;
    }
}

// Everything else stays internal to the module
internal sealed class PromotionsDbContext(DbContextOptions<PromotionsDbContext> options) : DbContext(options)
{
    protected override void OnModelCreating(ModelBuilder b)
    {
        b.HasDefaultSchema("promotions");   // own schema: promotions.Campaigns, promotions.Coupons
    }
}
```

```csharp
// SwiftBite.Promotions.Contracts/IDiscountCalculator.cs — the public door
public interface IDiscountCalculator
{
    Task<DiscountResult> CalculateAsync(CartSnapshot cart, CancellationToken ct);
}

public sealed record DiscountResult(decimal DiscountAmount, string? AppliedCampaign);
```

Now the checkout code in Ordering calls Promotions through the contract, **with a safety net**. This is exactly the fix for Tuesday's outage:

```csharp
// Inside the Ordering module
internal sealed class CheckoutHandler(IDiscountCalculator discounts, ILogger<CheckoutHandler> log)
{
    public async Task<CheckoutResult> HandleAsync(Checkout cmd, CancellationToken ct)
    {
        DiscountResult discount;
        try
        {
            discount = await discounts.CalculateAsync(cmd.Cart, ct);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            // Promotions is optional for checkout. Never let it block an order.
            // (A cancelled request isn't a Promotions failure, so cancellation still flows.)
            log.LogWarning(ex, "Discount calculation failed; continuing without discount");
            discount = new DiscountResult(0m, null);
        }
        // ... price the order, request payment, save
    }
}
```

> **Aha!** The try/catch is not the clever part. The clever part is the **design decision**: "Promotions is not allowed to break checkout." After that is written down, the code is easy. In [Chapter 5](#services-resilience), the same decision becomes a circuit breaker (it stops calls to a broken part).

**Tuesday's basket again:** one biryani, plus a free "buy one, get one" biryani. `CalculateAsync` throws an error. The code writes a warning to the log and continues with no discount.

Geeta can order, but she pays for both biryanis. The offer promised something else. So a fallback is a product decision, not only a code pattern.

**Edge cases and exceptions:**

- **A fallback that charges too much.** "No discount" is acceptable for a coupon that nobody noticed. It is not acceptable for a free item that the customer added on purpose. It is better to remove the free item and say so, or to turn the offer off.
- **Slow, not broken.** A 20-second query does not throw an error. It only keeps checkout waiting. Give even calls inside one process a time limit, with a linked `CancellationTokenSource`.
- **Cancelling is not failing.** If Geeta closes the app, the `when (!ct.IsCancellationRequested)` filter lets the cancel continue. The code does not price an order that nobody is waiting for.

### Step 2: enforce the boundaries with architecture tests

**The everyday example:** building rules with an inspector, not a poster in the entrance. The poster asks you not to remove walls that hold up the building. The inspector does not approve the work until the wall is back.

People soon break rules that are only on a wiki page. Rules that are part of the build stay. **NetArchTest** (or the similar **ArchUnitNET**) lets you write tests about your architecture.

The most important rule here is which projects may use which. It is simple enough to check with plain reflection (code that reads information about code):

```csharp
// tests/SwiftBite.ArchitectureTests/ModuleBoundaryTests.cs  (shape only)
using System.Reflection;

public class ModuleBoundaryTests
{
    private static readonly string[] Modules =
        ["Ordering", "Catalog", "Promotions", "Payments", "Delivery", "Notifications", "Accounts"];

    [Theory]
    [MemberData(nameof(ModulePairs))]
    public void Modules_only_depend_on_other_modules_contracts(string module, string other)
    {
        // Check project references by exact assembly name. A namespace-prefix rule such as
        // HaveDependencyOn("SwiftBite.Promotions.") would also match SwiftBite.Promotions.Contracts,
        // which is exactly the dependency we allow.
        var referenced = Assembly.Load($"SwiftBite.{module}")
            .GetReferencedAssemblies()
            .Select(a => a.Name)
            .ToHashSet();

        Assert.False(referenced.Contains($"SwiftBite.{other}"),
            $"{module} references the {other} implementation. Use SwiftBite.{other}.Contracts instead.");
    }

    public static IEnumerable<object[]> ModulePairs() =>
        from a in Modules from b in Modules where a != b select new object[] { a, b };
}
```

Add a second protection in the database. Each module's EF Core context connects with a **SQL user that has rights only on its own schema**. If the Ordering module tries `SELECT * FROM promotions.Coupons`, SQL refuses.

```sql
-- One database user per module, least privilege
-- (ordering_module is a user-assigned managed identity only the Ordering DbContext uses)
CREATE USER [ordering_module] FROM EXTERNAL PROVIDER;
GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::ordering TO ordering_module;
-- No grants on catalog, promotions, payments...
```

> **Production war story:** The first run of the architecture tests at SwiftBite found **212 violations** (broken rules). The worst one was a `ReportingController` that joined tables from five modules. The team did not fix all 212 at once. They **fixed the number as a limit**: the test passed with 212 and failed with 213. Every sprint (short work cycle) they lowered the limit. It reached zero in eleven weeks.

> **Boundary check:** these tests see only references in the code at build time, and database permissions. They see nothing else. A module can still call another over HTTP, through reflection or through a shared cache key.

**Edge cases and exceptions:**

- **`InternalsVisibleTo` back doors.** One such line in Promotions that names Ordering opens its hidden code to Ordering. Stop the build if a module gives this to anything except its own tests.

> **Mini-challenge:** the tests pass and the permissions are set. But a review finds that Ordering reads `promotions.Coupons`. Its connection string uses the App Service's shared identity. That identity was made `db_owner` (full database rights) "for a short time" during a data fix. What went wrong?

<details><summary>Answer</summary>

The permissions were correct but not used. Ordering never connected as `ordering_module`, and `db_owner` can read everything. Give each module's DbContext its own identity. Remove the role from the shared identity. Add a pipeline check that fails if two modules share an identity, or if any app identity has `db_owner`.

</details>

**Result of phase 1, three months later:**

- far fewer merge conflicts;
- the build is split into test runs for each module (14 minutes);
- Promotions bugs cannot crash checkout any more.

It is still one deployable, one App Service and one database. But now **the seams are real**.

### Step 3: decide which module to extract first

You still have one deployable app. Some modules now have a real reason to leave. But which one first?

**Rule of thumb:** the first service should be **low in risk and high in learning**. You are not only moving a module out. You are building the whole **ready-made path** for later services: CI/CD pipeline, container hosting, messaging, logging, tracing and secrets. Learn on something that will not lose money if it has a small problem.

This is SwiftBite's scorecard for moving modules out. Each score is 1–5, and a higher score means "move out sooner":

| Module | Independent change rate | Different scaling need | Low coupling to others | Low business risk if it breaks | Team ready | Total |
|---|---|---|---|---|---|---|
| **Notifications** | 3 | 4 | 5 | 5 | 4 | **21** |
| **Delivery tracking** | 5 | 5 | 3 | 3 | 4 | **20** |
| Catalog (browse) | 4 | 5 | 3 | 3 | 3 | 18 |
| Promotions | 5 | 2 | 2 | 3 | 3 | 15 |
| Payments | 2 | 2 | 2 | 1 | 3 | 10 |
| Ordering | 4 | 3 | 1 | 1 | 4 | 13 |

**Notifications** goes first. It only *receives* events ("order placed", "rider assigned") and sends push messages, SMS and email. If it fails, nobody loses money. At worst a push message is late. It is perfect for building the path.

**Delivery tracking** goes second. Thousands of riders send GPS positions every few seconds. This load is completely different from the rest of the app.

**Payments** and **Ordering** go **last**, or maybe never. Much depends on them, and the business risk is highest.

> **Watch out!** Teams love to move out the **most painful** module first, because it feels brave. That is usually the most connected one, and that is where such projects stop half-way. Start where you learn fastest and most safely.

**The everyday example:** a new driver practises in an empty car park on Sunday morning, not on a busy highway at rush hour. Notifications is the car park. Payments is the highway.

> **Boundary check:** the scorecard helps you talk. It does not decide for you. 21 against 20 means "equally good, decide for other reasons". A legal rule that says card data must be separate would matter more than every score. Score again after each move, because the new path changes "Team ready" for everyone.

### Step 4: the Strangler Fig pattern

Martin Fowler named this pattern after the strangler fig tree. This tree grows around an old tree, slowly takes its place, and later stands alone when the old tree is gone.

> **Aha!** You never turn off the old system all at once. You:
>
> 1. **put a router in front of it** (a piece that sends each request somewhere);
> 2. build the new piece next to it;
> 3. move traffic **one route (URL path) at a time**;
> 4. delete the old code only when nothing calls it any more.

**The everyday example:** rebuilding a railway station while trains still run. Open the new platform, move one train service, watch a week of rush hours, then move the next.

```mermaid
flowchart TB
  U["Customers and riders"]
  FD["Azure Front Door<br/>the routing facade"]
  subgraph OLD["Monolith on App Service"]
    MON["SwiftBite.Web<br/>everything else"]
  end
  subgraph NEW["New services on Container Apps"]
    TRK["Delivery Tracking service<br/>/api/tracking/*"]
    NOTI["Notifications service"]
  end
  SB["Azure Service Bus<br/>topic: order-events"]
  U --> FD
  FD -- "/api/tracking/* goes to new" --> TRK
  FD -- "everything else" --> MON
  MON -- "publishes OrderPlaced,<br/>RiderAssigned" --> SB
  SB --> NOTI
```

There are two ways to do this, and SwiftBite used both:

| Technique | How it works | Used for |
|---|---|---|
| **Route interception** (catch requests by URL) | A facade (Front Door, APIM or YARP) sends some URL paths to the new service | Delivery tracking: `/api/tracking/*` moves to the new service |
| **Event interception** (take over through events) | The monolith publishes events; the new service listens and takes over one job | Notifications: the monolith stops sending SMS itself and publishes `OrderPlaced` |

**One request during the move:** Sonu's app calls `GET /api/tracking/ORD-7781`.

| Moment | Who answers | Way back |
|---|---|---|
| Before | The monolith, through the default `/*` route | Not needed |
| Canary | YARP sends about 1 request in 20 to the new service | Set the YARP weight to zero |
| Cut-over (the full switch) | Delivery Tracking, through `/api/tracking/*` | Point the route back to the monolith's origin group |

> **Boundary check:** the Strangler Fig needs a **place to catch** the traffic: a URL, an event or a queue. Logic hidden in a nightly stored procedure (code inside the database) has no such place. First make a seam in the code (branch by abstraction: put an interface in front of it). The pattern also moves **requests**, not **data**. Moving data is a separate job ([Chapter 3](#services-data)).

> 🔗 **Deep dive:** [Design Patterns · Cheat sheet — Strangler fig vs branch by abstraction vs anti-corruption layer](#dp-cheatsheet/h-strangler-fig-vs-branch-by-abstraction-vs-anti-corruption-layer).

**Edge cases and exceptions:**

- **Caching at the edge** (on servers near the user). If the route caches, some users keep seeing answers from the old system. Keep caching off for API routes, or clear the cache at cut-over.

#### Choosing the facade

| Facade | How it routes | Best for | Watch out |
|---|---|---|---|
| **Azure Front Door** | Servers around the world; routes by path or host name to different origins (back-end servers) | Public web and mobile traffic, users worldwide, WAF (web firewall) at the edge | Only routing rules; no logic to change requests |
| **Azure API Management** | Routes APIs by path, version or header; policies | When you also need auth, rate limits and versions (see [Chapter 7](#services-gateways)) | Higher tiers cost money; do not let policies become business logic |
| **YARP** (Yet Another Reverse Proxy, a .NET library) | A .NET app that passes requests on; you can program all of it | Detailed routing, splits by header or percentage, in your own code | It is one more app to run and scale |
| **Application Gateway** | A load balancer in one region that reads HTTP (layer 7), with WAF | Routing in one region, inside a VNet (private network) | One region only, not global |

SwiftBite already used Front Door for the website, so a new **route** was the simplest facade:

```bicep
// Bicep (shape only — check API versions against current docs)
resource trackingRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2024-02-01' = {
  name: 'tracking-route'
  parent: afdEndpoint
  properties: {
    originGroup: { id: trackingOriginGroup.id }   // points at the Container App
    patternsToMatch: [ '/api/tracking/*' ]
    supportedProtocols: [ 'Https' ]
    forwardingProtocol: 'HttpsOnly'
    httpsRedirect: 'Enabled'
  }
}
// The existing default route ('/*') keeps pointing at the monolith's App Service.
```

For finer control, a small **YARP** gateway works well. For example, you can first send **5%** of tracking traffic to the new service:

```csharp
// Program.cs of a YARP gateway (shape only)
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"));
var app = builder.Build();
app.MapReverseProxy();
app.Run();
```

```json
{
  "ReverseProxy": {
    "Routes": {
      "tracking": { "ClusterId": "tracking", "Match": { "Path": "/api/tracking/{**rest}" } },
      "legacy":   { "ClusterId": "monolith", "Match": { "Path": "{**catch-all}" } }
    },
    "Clusters": {
      "tracking": { "Destinations": { "new": { "Address": "https://tracking.internal.swiftbite.app/" } } },
      "monolith": { "Destinations": { "old": { "Address": "https://swiftbite-web.azurewebsites.net/" } } }
    }
  }
}
```

#### Extracting Notifications, step by step

1. **Publish events from the monolith.** The monolith used to call `_sms.Send(...)`. In each of those places, it now also publishes an `OrderPlaced` event to a Service Bus topic. A topic is a channel that many services can listen to. For now, both ways run.
2. **Build the Notifications service** on Container Apps. It listens to the topic and sends messages through an email and SMS provider. Run it in **shadow mode**: it logs "I would have sent X" but sends nothing.
3. **Compare.** For one week, compare "what the monolith sent" with "what the new service would have sent". Fix the differences. There were three: time zones, Hindi message texts, and a missing "order cancelled" case.
4. **Switch.** Turn on real sending in the new service, and turn it off in the monolith with a **feature flag** (an on/off switch; more in [Chapter 9](#services-deployments)). To go back, change one switch.
5. **Delete.** Two weeks later, delete the notification code from the monolith. Teams often forget this step. **The move is not finished until the old code is gone.**

```csharp
// In the monolith, during the transition (shape only)
public async Task OnOrderPlacedAsync(Order order, CancellationToken ct)
{
    await _publisher.PublishAsync(new OrderPlaced(order.Id, order.CustomerId, order.RestaurantId), ct);

    if (!await _features.IsEnabledAsync("Notifications.UseNewService"))
    {
        await _legacySms.SendOrderConfirmationAsync(order, ct);   // old path, deleted after cut-over
    }
}
```

**Edge cases and exceptions:**

- **Publishing before the save is complete.** The order transaction may fail after the event has gone out. Then Notifications confirms an order that does not exist. Use an outbox ([Chapter 5 · The transactional outbox](#services-resilience/h-the-transactional-outbox-the-dual-write-trap)).
- **Both ways send during the switch.** The instances see the flag change at slightly different times. Give each notification a key made of order ID and message type, and drop repeats.

#### The anti-corruption layer during extraction

The new Delivery Tracking service does not want the monolith's `Order` with 87 properties. It wants a clean `DeliveryJob`. So it puts an **anti-corruption layer (ACL)** at its entrance that translates:

```csharp
// Delivery Tracking service: translate the monolith's event into our own model (shape only)
internal static class LegacyOrderTranslator
{
    public static DeliveryJob ToDeliveryJob(LegacyOrderPlacedV1 e) => new(
        JobId: DeliveryJobId.From(e.OrderId),
        Pickup: new Location(e.Restaurant.Lat, e.Restaurant.Lng, e.Restaurant.AddressLine1),
        // No coordinates, no delivery job: reject the event rather than invent a location at 0,0
        Dropoff: e.DeliveryLat is { } lat && e.DeliveryLng is { } lng
            ? new Location(lat, lng, e.DeliveryAddress ?? "")
            : throw new InvalidLegacyEventException(e.OrderId, "missing drop-off coordinates"),
        ReadyBy: e.EstimatedPrepMinutes is int m ? e.PlacedAtUtc.AddMinutes(m) : e.PlacedAtUtc.AddMinutes(20));
}
```

The messy names and empty fields from the old system stop at the entrance. Inside, the Delivery model stays clean.

**Edge cases and exceptions:**

- **Missing data.** The translator rejects an event with no delivery location. It does not invent 0,0, which is a point in the Atlantic Ocean. The message goes to the dead-letter queue (a place for messages that failed), and support fixes the address. Use a default value only where the business agreed one, like the 20-minute cooking time.
- **An ACL that starts to think.** It translates; it does not decide. If business rules appear in `LegacyOrderTranslator`, move them to the Delivery model.

#### Dual-running and cut-over

| Stage | Traffic | Old code | New code | Exit criteria |
|---|---|---|---|---|
| **Shadow** | 100% old | Serves users | Gets copies; results are compared | Differences understood and fixed |
| **Canary** | 5% new, 95% old | Serves most users | Serves a small share | Error rate and latency (response time) equal or better for 3 days |
| **Ramp** (increase step by step) | 25% → 50% → 100% | Gets smaller | Grows | The same, at each step |
| **Cut-over** | 100% new | Not used but can still be deployed | Serves everyone | Two weeks stable |
| **Delete** | 100% new | Removed | Owns the job | Code, tables and settings are gone |

Here are the same stages as a diagram. Every stage before Delete has a way back:

```mermaid
stateDiagram-v2
  state "Cut-over" as CutOver
  state "Rolled back · all traffic on the monolith" as RolledBack
  [*] --> Shadow
  Shadow --> Canary: differences understood and fixed
  Canary --> Ramp: errors and latency equal or better for 3 days
  Ramp --> CutOver: same checks pass at each step
  CutOver --> Delete: two weeks stable
  Delete --> [*]
  Canary --> RolledBack: regression
  Ramp --> RolledBack: regression
  CutOver --> RolledBack: regression
  RolledBack --> Shadow: fix, then compare again
```

> **Boundary check:** shadow mode is easy for reading, and for jobs that you can fake, like notifications. You cannot shadow charging a card or booking a rider, because it would happen twice. Compare the decision instead ("what would you have charged?") and replace the real action with a fake one.

> **Production war story:** SwiftBite's first tracking cut-over went to 100% on the first day, because "it worked in staging" (the test environment). At 19:30 that Friday, rider positions reached 3,000 per second. The new service had no free database connections left, and riders disappeared from customers' maps for 12 minutes. Going back was easy: point the Front Door route back to the monolith. But they remembered the lesson: **increase traffic step by step, and do it in busy hours, not quiet ones**. Quiet hours prove nothing.

### Step 5: count the hidden costs before going further

After the first two services moved out, Anita asked a fair question: "Should we move everything out?" You showed this table. The numbers are **illustrative** for a company of SwiftBite's size, but the types of cost are real.

| Hidden cost | What it means | SwiftBite reality after 2 services |
|---|---|---|
| **Operations work** | Every service needs pipelines, hosting, scaling rules, dashboards, alerts and on-call | Platform work took about 1.5 full-time engineers |
| **Network latency** (delay) | Every network step adds milliseconds; long chains add them all | A tracking call went from \~2 ms inside one process to \~25 ms over the network |
| **Partial failure** | A system you depend on can be slow, down, or return nonsense | Needed timeouts, retries, circuit breakers ([Chapter 5](#services-resilience)) |
| **Data consistency** (data agreeing) | No more transactions across modules | Needed events, and data that agrees a little later ([Chapter 3](#services-data)) |
| **Testing** | Integration tests (testing parts together) need several services running; contracts slowly differ | Added contract tests and a shared test environment |
| **Observability** (seeing what happens) | Logs are spread across services | Needed correlation IDs and tracing ([Chapter 4](#services-observability)) |
| **Cloud cost** | Each service has a minimum amount of compute, plus a message broker, plus logs | The monthly bill for just these two services was several times what the same work cost in the monolith |
| **Mental load** | Engineers must understand distributed systems, not only C# | Two weeks of training for every new person |
| **Versions** | APIs and event schemas must keep working with old users | Added rules for schema versions ([Chapter 6](#services-messaging)) |

> **Aha!** Microservices are like owning several cars, not one family van. That is great when the family really must be in five places at once. It is expensive and tiring if everyone goes to the same school.

**The maths (illustrative):**

- Checkout calls Catalog, then Promotions, then Payments.
- That makes four pieces, and each one is 99.9% available (working).
- The whole chain is about 99.6% available (0.999 multiplied four times).

This sounds close, but in hours it is about 35 hours a year of failed checkouts, not about 9. [Chapter 6 · The availability maths of a call chain](#services-messaging/h-the-availability-maths-of-a-call-chain) shows how messaging stops this multiplying.

> **Boundary check:** most of these costs are **for each service**, not for each line of code. So a few services of the right size are affordable, and fifty very small ones are not. For example, a service that only sends SMS messages still needs its own pipeline, alerts and on-call.

### Step 6: know when NOT to use microservices

Use this checklist before you move out any service. If you answer "no" three or more times, **stay modular, and stay a monolith**.

- [ ] Do **different teams** need to release this part **alone**, at a different speed?
- [ ] Does this part need **very different scaling or availability** from the rest?
- [ ] Is the **business boundary stable**? (If you are still learning the business, boundaries will move, and moving them across a network is painful.)
- [ ] Do you already have **automatic CI/CD**, **infrastructure as code**, and **logging and tracing in one place**?
- [ ] Can the team handle **eventual consistency** (data that agrees later) for this data?
- [ ] Is there a **different technology need** (another language, runtime or data store)?
- [ ] Is the expected benefit bigger than the costs in the table above?

Microservices are usually a mistake here:
- A **new startup** that is still looking for the product that customers want. (The monolith in Chapter 1 was the right choice.)
- A team of **fewer than \~10–15 engineers**.
- **Weak DevOps**: releases by hand, no monitoring.
- A business that is **mostly simple create, read, update and delete** with closely linked data.
- Using microservices to "fix" **bad code**. Bad code in one place becomes bad code in twenty places, plus a network.

The Promotions engineer comes to Anita with a wish. "We release more often than most teams. Can we be a service of our own?"

"Maybe," says Anita. "Let's ask the list, not me."

**Use it on Promotions after phase 1:**

- A different release speed? Yes.
- A different scaling need? No.
- A stable boundary? No. Is loyalty inside it or outside?
- Can discounts be late? No, they must be right at payment time.
- A new technology? No.

With four "no" answers, Promotions stays a module. The fallback had already fixed the outage.

> **Boundary check:** the checklist says "not yet", never "never". Use it again when a fact changes, for example when a second team joins Promotions. Also, legal separation (card data, strict audit) can be a good reason for a separate deployable at any team size.

### The distributed monolith: the worst of both worlds

SwiftBite almost fell into this trap in year 2. The team moved out six services, but:
- They all **used one shared database** and read each other's tables.
- Ordering called Catalog, which called Promotions, which called Accounts, **synchronously** (each waits for the next), on every request.
- To release a change in Ordering, they had to release Catalog and Promotions **at the same time**, because a shared library of DTOs (data objects) had changed.
- One slow service made everything slow.

That is a **distributed monolith**: you pay all the costs of separate services and get none of the independence.

**The everyday example:** the members of a music band move to four cities, but still play every song together over a video call. There are four practice rooms and a lot of delay, and nobody can play alone.

Here are the trap and the better shape that the fixes below lead to:

```mermaid
flowchart TB
  subgraph DM["Distributed monolith · the year 2 trap"]
    direction TB
    o1["Ordering"] -->|"sync call"| c1["Catalog"]
    c1 -->|"sync call"| p1["Promotions"]
    p1 -->|"sync call"| a1["Accounts"]
    db1[("One shared database")]
    lib["Shared DTO library"]
    o1 --> db1
    c1 --> db1
    p1 --> db1
    a1 --> db1
    lib -.->|"forces lockstep releases"| o1
    lib -.-> c1
    lib -.-> p1
  end
  subgraph IS["Independent services · after the fixes"]
    direction TB
    c2["Catalog"] -->|"publishes menu changes"| bus["Service Bus"]
    bus -->|"Ordering keeps a menu snapshot"| o2["Ordering"]
    c2 --> cdb[("Catalog's own store")]
    o2 --> odb[("Ordering's own store")]
  end
```

| Symptom | What it tells you | Fix |
|---|---|---|
| "We must deploy services A, B and C together" | Shared contracts or a shared database | Version the contracts; give each service its own data ([Chapter 3](#services-data)) |
| A shared `SwiftBite.Common` library with business models | Hidden coupling | Reduce it to very small value types; copy business models, do not share them |
| Long chains of calls that wait | Each service needs the others to be up at the same moment | Events and asynchronous messaging ([Chapter 6](#services-messaging)) |
| One service down means everything is down | No separation of failures | Timeouts, circuit breakers, fallbacks ([Chapter 5](#services-resilience)) |
| Every feature changes four services | The boundaries are wrong | Draw the boundaries again; maybe join services again |

> **Watch out!** **Joining services together again is a valid choice.** Suppose two services always change together, deploy together and call each other all the time. Then they are one bounded context that only looks like two. Join them. This is not a failure; it is learning.

> **Mini-challenge:** imagine that Delivery was split into Delivery and Dispatch. Last quarter, 18 of 20 Delivery changes also needed a Dispatch change. The two services call each other dozens of times for each order. The Delivery team owns both. Should you split more, keep them, or join them?

<details><summary>Answer</summary>

Join them. They change, deploy and talk together, under one owner. They are one bounded context that only looks like two. Joining removes a network step for each call and removes a pipeline. No team loses independence, because there was only one team.

</details>

### Sizing services: as small as needed, not as small as possible

The word "micro" causes a lot of harm. There is **no target number of lines of code**. A good service is:
- **Owned by one team** (a team can own several services, but each service should have one owner).
- **Matched to one bounded context**, or a meaningful part of one.
- **Able to deploy alone**, without planning with others.
- **Able to do its job when the services next to it are down**, at least in a reduced way.
- Small enough that a new engineer understands it in **a few days**.

| Too big | Just right | Too small ("nano-services") |
|---|---|---|
| Several teams change it; it covers several contexts | One team, one context, deploys alone | One service for each database table or for each action |
| Back to monolith problems | Independence, with a cost you can manage | Too many calls between services, transactions across services everywhere, very high running cost |

**The everyday example:** a kitchen has sections (grill, sweets, cold dishes), not one cook for each ingredient. A "tomato section" would pass tomatoes around all evening. Nano-services are tomato sections.

> **Boundary check:** "one team" and "understood in a few days" are rough guides. The rider assignment algorithm can be large and still be one service, because splitting an algorithm across a network helps nobody.

In the end, SwiftBite has **8 services for about 120 engineers** (by [Chapter 11](#services-scale)), plus a few functions for background jobs. Not 80. Not 300.

### Pros, cons and trade-offs of this chapter's approach

"Read the fourth row twice," says Meera. "I once worked at a company that did it."

"And how was the new system?" asks Anita.

"I can't tell you. Nobody ever saw it."

| Approach | Pros | Cons | Choose when |
|---|---|---|---|
| **Stay a monolith** | Simplest, cheapest, fastest to change at the start | Coupling grows with team size | Small team, new product |
| **Modular monolith** | Clear boundaries, one deploy, no network costs, easy refactoring | Still one shared release and one unit to scale | Most teams of 10–60 engineers |
| **Strangler Fig moves** | Low risk, step by step, always ready to release, you can go back | Two systems to run for some time; the facade adds a network step | You have proven seams and a real reason to move a part out |
| **Big-bang rewrite** (everything at once) | A fresh start (in theory) | Usually late, over budget, and loses business rules that nobody wrote down | Almost never |
| **Full microservices** | Teams work alone, scale only what needs it, failures stay separate | Highest running cost and mental load | Many teams, strong DevOps, clear and stable business areas |

## Production war stories

A split isn't finished when the first service runs. Two of these three stories begin after that day.

> **Production war story: the shared DTO that stopped six teams.** During the change, SwiftBite created `SwiftBite.Contracts.Common`. It is a NuGet package (a shared .NET library) with DTOs that every service used.
> The Ordering team added a required field to `OrderDto`. Five other services broke on their next build. For two weeks, all six teams had to deploy together.
> **Lesson:** each service owns its own contracts. Each user of a contract keeps its own copy of the shape it needs. Changes only add things, and have versions.

> **Production war story: the rewrite that was never released (illustrative).** Before SwiftBite, Meera worked at a company that tried to rewrite its whole monolith "properly" as microservices. After eighteen months, the new system had 70% of the old features. The old system had grown by 30% in that time. The project was cancelled. **Lesson:** the Strangler Fig works because the business never waits for you. Each step gives value by itself.

> **Production war story: the forgotten delete.** A year after Notifications moved out, an engineer found the old SMS code still in the monolith. It still ran on one rare path (password reset). Customers got **two** SMS messages for every reset. **Lesson:** "delete the old path" is a real task with a ticket, an owner and a date.

## Interview corner

When Anita looks for new engineers, she likes the second question best. "Everybody can tell me why they want microservices," she says. "I want to hear why you'd wait."

1. **What is a bounded context and how is it related to a microservice?** It is a boundary where one business model and one set of words apply. It is the best starting choice for a service boundary. A service should rarely cover two contexts. More in [Interview bank · Junior and mid-level](#services-interview-junior).
2. **Why would you choose a modular monolith over microservices?** You get clear boundaries and owners without the network, data and running costs. You can still move parts out later, because the seams are already there.
3. **Explain the Strangler Fig pattern.** Put a routing facade in front of the old system. Build the new function next to it. Move traffic route by route (or event by event). Delete the old part when nothing uses it. See [Interview bank · Senior](#services-interview-senior).
4. **What is a distributed monolith and how do you recognise one?** Its services must be deployed together, share a database, or call each other in long chains where each waits. You pay for separate services without getting independence.
5. **How does Conway's Law affect architecture decisions?** Systems copy how people communicate. Design team boundaries and service boundaries together, as in [Interview bank · Principal and architect](#services-interview-principal).

## Check your understanding

1. Is every bounded context a microservice?

<details><summary>Answer</summary>

No. A context is a language boundary and the best first guess for a service. Several contexts can share one deployable as modules. The strict rule is the other way round: a service should almost never cover two contexts.

</details>

2. Checkout catches every error from Promotions, including cancellation. Geeta closes the app in the middle of checkout. What happens?

<details><summary>Answer</summary>

The code treats the cancellation as a Promotions failure. It then prices and saves an order that nobody is waiting for. Filter with `when (!ct.IsCancellationRequested)`.

</details>

3. You want 5% of tracking traffic to go to the new service. Do you use a Front Door route or YARP?

<details><summary>Answer</summary>

YARP. A Front Door route moves a whole path pattern. Percentage splits in your own code are a job for YARP, with Front Door sending `/api/tracking/*` to the YARP gateway.

</details>

4. Nine engineers, one product, and they are still learning the business area. They ask for microservices. What do you advise?

<details><summary>Answer</summary>

A modular monolith with boundaries that the build enforces. They fail most of the "when not to" checklist, and clean modules keep the option to move parts out later.

</details>

5. Three services must always deploy together when a shared DTO package changes. Name this problem and give the first fix.

<details><summary>Answer</summary>

A distributed monolith. Each service owns its contracts, changes only add things and have versions, and each user of a contract keeps its own copy of the shape it needs.

</details>

## Key takeaways

- The choice is a **range**: monolith → modular monolith → services. Move right only when the pain is worth the cost.
- Use **DDD** (shared business language, subdomains, bounded contexts, aggregates, context maps) and **event storming** to find the seams in the **business**, not in the code.
- **Conway's Law** is real: design teams and services together.
- Build a **modular monolith** first, and **enforce** its boundaries with architecture tests and database permissions for each schema.
- Move parts out with the **Strangler Fig**: a facade (Front Door, APIM or YARP), then shadow → canary → ramp → cut-over → **delete**.
- Choose the first service for **low risk and high learning**, not to look brave.
- Count the **hidden costs**, use the **"when not to" checklist**, and watch for the **distributed monolith**.
- Services should be **as small as needed, not as small as possible**.

## Next steps

- [Chapter 3 · Who owns the data](#services-data)
- [Chapter 4 · Observability and correlation IDs](#services-observability)
- [Chapter 1 · The humble monolith](#services-monolith)

## Sources

- Eric Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software* (2003).
- Vaughn Vernon, *Implementing Domain-Driven Design* (2013) and *Domain-Driven Design Distilled* (2016).
- Sam Newman, *Building Microservices* (2nd edition, 2021) and *Monolith to Microservices* (2019).
- Martin Fowler, "StranglerFigApplication" and "MonolithFirst", martinfowler.com.
- Martin Fowler and James Lewis, "Microservices", martinfowler.com (2014).
- Alberto Brandolini, *Introducing EventStorming*.
- Matthew Skelton and Manuel Pais, *Team Topologies* (2019).
- Melvin E. Conway, "How Do Committees Invent?" (1968).
- Chris Richardson, microservices.io: "Pattern: Decompose by subdomain", "Pattern: Strangler application".
- Microsoft Learn, Azure Architecture Center: "Strangler Fig pattern", "Anti-corruption Layer pattern", "Using domain analysis to model microservices", "Identify microservice boundaries", "Microservices architecture style".
- Microsoft Learn: "Routing architecture overview" for Azure Front Door; "YARP documentation" (Yet Another Reverse Proxy).
- NetArchTest (GitHub: BenMorris/NetArchTest).
- Backstage documentation: Software Catalog — https://backstage.io/docs/features/software-catalog/
