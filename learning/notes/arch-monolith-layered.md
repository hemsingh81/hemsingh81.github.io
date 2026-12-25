---
title: Chapter 1 · Monolithic and layered (N-tier) architecture
track: Architecture Patterns on Azure
date: 2026-12-06
summary: Build MelaPass's six-week MVP as a layered monolith on Azure App Service and Azure SQL Database, learn how presentation, business and data layers work, tell logical layers from physical tiers, and see the month-9 pain that starts the journey to services.
---

Do you want to build something big? Then draw two boxes: one app and one database. That sounds like a beginner's answer, but it's often what an experienced architect draws on day one. Here you learn how to keep that one app tidy with layers, and how to spot when it's no longer enough.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a monolith and a layered app are, in your own words.
- Follow one request through the presentation, business and data layers.
- Compare logical layers with physical tiers.
- Choose between scaling up, a modular monolith and splitting into services.
- Find the warning signs that one app is starting to hurt.

## In short

Every architecture journey needs a starting point. For almost every product, that starting point is a **monolith**: one application, built and deployed as one unit, usually with one database.

MelaPass started there. Amit built the first version in six weeks. It was an ASP.NET Core app on **Azure App Service** with one **Azure SQL Database**. This was the right choice.

Inside that one app he kept the code tidy with **layers**:

- a presentation layer that handles HTTP (web requests);
- a business layer that holds the rules;
- a data layer that talks to the database.

You will see how that works, why it was smart, and the exact month it started to cause problems.

> 🔗 **Deep dive:** This chapter is the easy first step. For a strict version of layering that focuses on boundaries, see [Design Patterns Ch 1 · Layered (N-tier) architecture](#dp-layered-hexagonal-clean/h-pattern-layered-n-tier-architecture). For a full monolith build with a different story, see [Services Ch 1 · The humble monolith](#services-monolith).

## Words you need

| Word | Simple meaning |
|---|---|
| Monolith | One app, built and deployed as one unit |
| Layer | A part of the code with one job |
| Tier | A place where code runs, such as a server |
| Coupling | How much one part breaks when another part changes |
| Cohesion | How well the code inside one part belongs together |
| Transaction | Database steps that all happen, or none happen |
| Commit | Save a transaction for good |
| Instance | One running copy of the app |
| Memory leak | The app keeps using more memory and never gives it back |
| Thread | A worker inside the app that handles one task at a time |
| Connection pool | A set of open database connections that requests share |
| Shared fate | Parts that share one process fail together |
| Scale up | Use a bigger server |
| Scale out | Run more copies of the app |
| Deploy | Put a new version of the app live |

## The MelaPass moment

**Month 9. Wednesday afternoon. Your third day.**

14:10. The meeting room still smells of this morning's cold chai (tea). Someone has written the drop's timeline on the whiteboard in red marker.

One line is circled twice: **10:02, app restarted**. Through the glass you can see Amit at his desk. He is looking at a memory graph that goes up very steeply.

Sunita has asked for one sentence she can tell the organisers by five o'clock. Nobody has written it yet.

This morning you watched the **Diwali on the Common** drop from the back of the office. The [story page](#arch-story) tells it minute by minute.

- About 40,000 fans arrived in the first minute after 10:00.
- For two minutes the app kept working.
- Then a small memory leak in the ticket-PDF code filled the App Service's memory.
- The app restarted, and **checkout restarted with it**.
- Fans who were in the middle of paying saw an error page.

MelaPass still sold all the festival tickets, but slowly and painfully.

Now Arjun, the principal cloud architect, has taken you into a meeting room. He writes "the monolith" in a box on the whiteboard.

> **Arjun:** "Amit didn't do anything wrong. Before we talk about what broke this morning, you need to understand why this design was right when he built it. Most of the mistakes I see in architecture come from people who skip that step. So let me take you back to month 0."

**Month 0. A rented desk above a sari shop in Leicester.**

Sunita has a spreadsheet, a set of slides for investors and a promise. Three festival organisers have agreed to sell tickets through MelaPass, if it is live in time for the spring season. That gives the team **six weeks**.

The team is small:

- Amit is the lead developer.
- Neha joined last week, straight from a coding bootcamp (short, intense course).
- Suresh looks after operations part-time.

Mohan writes the list of features on a whiteboard:

- Fans browse events and see seat maps.
- Fans buy up to six tickets per event and pay by card through the card payment partner.
- Fans get a ticket PDF with a QR code by email.
- Venues scan the QR code at the gate.
- Organisers see sales and get paid weekly.

Arjun, the principal cloud architect, is giving advice two days a week. On day one he draws two boxes on the whiteboard and nothing else.

> **Arjun:** "One web app. One database. That's the architecture."
>
> **Neha:** "That's it? I read that everyone uses microservices now."
>
> **Arjun:** "Everyone who has a hundred engineers and ten years of knowing their business, maybe. We have four people and six weeks. We don't know yet which parts of MelaPass will be busy, which will change every week, or where the natural dividing lines are. A monolith lets us find out cheaply. Moving a wall inside one codebase is a refactor (tidying the code). Moving a wall between two services is a migration (a big move)."

Amit agrees, on one condition. The code inside that one app will be **layered**. This keeps HTTP code, business rules and database code from getting mixed together. On the first morning he sets up three folders: `Web`, `Domain` and `Data`.

Six weeks later, in **month 2**, MelaPass goes live. The first big sale is the **Holi Colour Run**. About 1,800 tickets sell in the first hour (all numbers in this track are illustrative).

The app runs on two App Service instances. The database has very little work, and Suresh sleeps all night. The whole platform costs less per month than the team's coffee.

Back in the meeting room in month 9, Arjun taps the box on the whiteboard.

> **Arjun:** "Seven months later, that same app has over 200,000 lines of code and 12 developers working in it every day. It did its job brilliantly. This morning it showed us its limits. Let's start with the shape Amit built, because you can't fix a design you don't understand."

That shape, the **layered monolith**, is the starting point for the whole track. Everything in later chapters answers something that this design does well or badly.

## The Simple Concept

A **monolith** is one app that you deploy as one piece. **Layers** are areas inside it, and each area has one job.

> [!IMPORTANT]
> Calls go in one direction only: presentation, then business, then data. If this rule breaks, you no longer have real layers.

### The analogy: a busy curry house

Think of a popular curry house (Indian restaurant) on a main street. It is **one building**. Inside, the work is split into three areas, and each area has one job:

- **Front of house** (dining area). Waiters greet guests, take orders and bring food to the table. They never cook.
- **The kitchen.** Chefs follow the recipes and the house rules ("no more than six dishes per table at once", "the lamb takes 40 minutes"). They never seat guests.
- **The store room.** Shelves, fridges and freezers hold the food. A store-room assistant gets what the chef asks for and puts deliveries away.

Orders go **inwards**: waiter → kitchen → store room. Food comes **back out**. A waiter never walks into the store room to take a bag of rice. The store room never decides what goes on the menu.

This one building with three areas is a **layered monolith**:

- **Monolith** means "one building". Everything is under one roof. It opens and closes together. It shares one front door, one electricity supply and one set of staff toilets.
- **Layered** means "areas with one job each, that only talk inwards".

In a real curry house, people notice a waiter who walks into the store room and send him back. In code, nothing stops a Razor page (web page file) from opening a SQL connection.

The walls between layers exist only while the team (and, ideally, an automated test) protects them.

### Mapping the analogy to software

> **Neha:** "So the store room is the database?"
>
> **Arjun:** "Almost. The store room is the code that fetches things. The database is the freezer at the back of it."
>
> **Neha:** "And if Amit buys another freezer?"
>
> **Arjun:** "Then the store-room assistant learns something new. The chef doesn't notice."

| In the curry house | In MelaPass | What it does |
|---|---|---|
| The building | The App Service app `app-melapass-web-prod-uks` | One unit to deploy. It starts, stops and gets updated as a whole. |
| Front of house (waiters) | **Presentation layer**: minimal API endpoints and Razor pages | Handles HTTP. Checks that the request has the right form, then passes it to the business layer. |
| The kitchen (chefs and recipes) | **Business layer**: `BookingService`, `PricingService` | Holds the rules: ticket limits, prices, refunds, who may do what. |
| The store room (shelves and fridges) | **Data layer**: EF Core repositories (classes that save and load data) | Reads and writes data. Knows tables and SQL, knows nothing about HTTP. |
| The walk-in freezer at the back | **Azure SQL Database** `sqldb-melapass` | Where the data really lives, safely, even when the lights go off. |
| A second branch across town | A second App Service **instance** | An identical copy of the whole building, to serve more guests. |
| A kitchen fire | A memory leak or a crash | Closes the whole building, including the bar that never touched the cooker. |

> **In plain English:** A monolith is one app that you deploy as one piece. Layers are tidy rooms inside that app. Each room has one job and only calls inwards.

### Three words you will hear a lot

- **Layer**: a group of code with one job. It is about **how you organise code**. Layers live in folders, projects or namespaces (named groups of code).
- **Tier**: a physical place where code runs, such as a server, an App Service plan or a database server. It is about **where code runs**.
- **N-tier**: an older name for "an app split into layers that may run on separate tiers". People often say "N-tier" when they mean "layered", and that is fine in normal talk. You will see the exact difference later in this chapter.

> **Aha!** The kitchen analogy hides the most useful fact about layers. You can **replace a chef** without training the waiters again, as long as the dish names on the menu stay the same. In software, you can rewrite the pricing rules without touching the endpoints, as long as the method that the endpoints call keeps the same shape. That is why layers make change cheaper.

### Two more words: coupling and cohesion

Architects judge any design, from one class to a whole platform, with two words.

- **Coupling** is how much one part breaks when another part changes. Suppose changing the rice supplier forces every waiter to learn new table numbers. Then the waiters and the store room are **tightly coupled**. Low coupling is good: you can change one area without touching the others.
- **Cohesion** is how well the things inside one part belong together. A kitchen that only cooks has **high cohesion**. A kitchen that also does the accounts and gives out parking permits has low cohesion. High cohesion is good: everything about one job is in one place.

| | Good | Bad |
|---|---|---|
| **Coupling** (between parts) | Low: the business layer only knows the data layer's interface (list of methods), not its tables | High: a page reads SQL tables directly, so renaming a column breaks the page |
| **Cohesion** (inside one part) | High: every pricing rule is in `PricingService` | Low: pricing rules are spread across endpoints, stored procedures and a nightly job |

> **In plain English:** Aim for parts that do not depend much on each other (low coupling) and that each do one clear job (high cohesion). Every pattern in this track is a tool for these two goals.

#### Worked example: one small change, counted

In month 5, organisers ask for **accessible seats**. Some seats are marked. Only fans who tick "I need step-free access" may book them. Here is where that change goes in two versions of MelaPass (file counts are illustrative):

| | Messy version | Amit's layered version |
|---|---|---|
| Where "may this fan book this seat?" lives | The seat-map page, the checkout endpoint, a stored procedure and the mobile API, each with its own copy | `BookingService`, once |
| Files changed | 9, across four folders | 4: one column, one rule, two endpoints that pass the tick box through |
| Places a future bug can hide | 4 copies that can become different | 1 |
| Can the rule be unit-tested without a database? | No | Yes |

The feature is the same. The difference is cohesion (the rule is in one place) and coupling (the endpoints only pass a flag (yes/no value) through; they do not know the rule).

> **Boundary check:** low coupling is not zero coupling. Every part must depend on something. Putting an interface around every class "just in case" adds extra steps. Those steps take time to read and give nothing back. Separate only the things that really change at different times: rules and storage, or MelaPass and the card payment partner.

**Edge cases and exceptions:**

- **Repeated code is not always worse than coupling.** The fan's six-ticket limit and an organiser's "max 200 complimentary (free) tickets" look alike. But they change for different reasons and at different times. Joining them into one shared method links two things that only look the same.
- **A shared model links layers without you noticing.** Suppose EF Core saves the `Order` entity (database object), and the mobile app gets the same JSON shape. Then renaming a column changes Pooja's API. Give each edge its own small shape.

> **Mini-challenge:** Mohan's organiser sales page reads `db.Orders` directly from a Razor page, "just for this one screen". In month 6, Amit splits the `Total` column into `Subtotal` and `BookingFee`. What happens to the sales page, and when does anyone find out?

<details><summary>Answer</summary>

If the page uses the EF Core entity, the build fails. Amit must then fix a page that he did not know about. If it uses a raw SQL string, the code builds without errors.

It then fails while running, with an "invalid column" error, on an organiser's screen, probably on payment day. In both cases, a storage change broke a screen that had nothing to do with it. That is high coupling.

Send the page through the business layer (or a query service), so storage changes stop at the data layer.

</details>

### What makes a layered monolith "good"

A layered monolith is not "a pile of code in one project". A good one has a few simple rules:

1. **Calls only go inwards** (or "down"): presentation → business → data. Never the other way.
2. **Each layer only knows about the layer next to it.** The presentation layer does not write SQL. The data layer does not return HTTP status codes. For example, it says "no such seat", and never `404`.
3. **Business rules live in one place.** If "max six tickets per fan" appears in three controllers and a stored procedure, you do not have layers. You have a mess with folders.
4. **One database, used through one data layer.** No hidden queries from a Razor page straight into SQL.

> **Watch out!** "Monolith" describes **how you deploy**, not **how well you design**. A monolith can be very well organised, or a messy "big ball of mud". Most problems that people blame on monoliths really come from poor boundaries inside the app.

> **Boundary check:** layers organise **code**. They give no protection while the app is **running**. For example, the tidiest `BookingService` stops too when the code next to it fills the memory. A leak in the data layer and a leak in the business layer crash the same process. Layers make change cheaper and testing easier. They promise nothing more.

**Edge cases and exceptions:**

- **The pass-through layer.** For simple reads ("list my orders"), the business layer often just passes the call on. That is fine. Do not invent rules to give the layer work. Do not skip it either. If you skip it, you must rewire that read when it gets a rule later.
- **Some jobs do not fit in one layer** (cross-cutting concerns). Logging, sign-in checks and timing run everywhere. Put them in middleware or decorators (code that wraps other code) around the layers. Do not copy them into each method.
- **Who owns the transaction?** Suppose `PlaceOrderAsync` calls two repositories, and each calls `SaveChangesAsync`. Then you get two transactions, and a crash between them saves half an order. Let the business layer decide what belongs together, and save once.

## How It Works (The Flow)

Let us follow one real request through Amit's month-2 design. A fan called "Fan 1042" (we do not name fans) wants two tickets for the Holi Colour Run.

### The request, step by step

1. **The fan taps "Buy 2 tickets".** The browser sends `POST /orders` with the event ID and two seat IDs over HTTPS. App Service's built-in load balancer (traffic sharer) picks one of the running instances of `app-melapass-web-prod-uks`.
2. **The presentation layer gets it.** A minimal API endpoint checks the form of the request (are the IDs numbers? is the fan signed in?). Then it calls `BookingService.PlaceOrderAsync(...)`. It does no business thinking.
3. **The business layer applies the rules.** `BookingService` checks the ticket limit (six per fan per event). It asks the data layer if the seats are still free. It works out the price in £ and builds an `Order` object.
4. **The data layer saves it.** The order repository uses EF Core to write the order and mark the seats as sold in **one database transaction** in Azure SQL. A transaction means "all of it happens, or none of it does". A bank transfer is like this: it cannot take money out without putting it in somewhere.
5. **Back in the business layer, the ticket PDF is made.** In the month-2 design this happens **inside the same request**. The code makes a PDF with a QR code, saves it to Blob Storage (file storage) in `stmelapassproduks`, and sends the email.
6. **The answer travels back out.** The business layer returns a result. The presentation layer turns it into `201 Created` with the order number. The fan's screen says "You're going!"

> **Boundary check:** the "one transaction" in step 4 covers Azure SQL and nothing else. The PDF in Blob Storage and the email in step 5 happen **after** the commit and outside it. The database can promise "order and seats together, or neither". It cannot promise "order, PDF and email together".

**Edge cases and exceptions:**

- **Step 5 fails after step 4 committed.** The order is saved, but the fan gets a `500` error and thinks nothing happened. Catch failures after the commit, return `201` anyway, and let a retry job finish the PDF and email.
- **The fan presses "Buy" again.** Their second request finds their own seats "taken" and gets a `409`, which looks like a sell-out. Send a request ID with each tap. Return the first order when the same ID arrives twice.
- **An empty basket.** `seatIds` with zero items passes a "six or fewer" check. Check the form (one to six seats) at the edge, in the presentation layer.

> **Mini-challenge:** on a quiet Tuesday in month 3, the email provider starts taking 30 seconds to accept each message. Go through steps 1 to 6 for Fan 1042. What does the fan see, what is in `sqldb-melapass`, and what happens if they refresh and try again?

<details><summary>Answer</summary>

Steps 1 to 4 finish in milliseconds and the order **commits**. Step 5 then waits 30 seconds on the email call while the fan looks at a loading circle. Most people do not wait 30 seconds.

They think it is broken and refresh, even though the order and seats are already saved. When they try again, the seats are now theirs, so the seats are "taken". They get "Seat taken" for their own seats, and support gets a confused email.

The fix is the one MelaPass makes later: move slow, non-essential work out of the request.

</details>

### The picture

Look at the big frame first. Everything inside it is **one process**. Later, that frame will matter more than the arrows.

```text
  Fan's browser or phone
          |
          | (1) POST /orders, HTTPS
          v
+------------------------------------------+
| app-melapass-web-prod-uks (one process)  |
|                                          |
|  +------------------------------------+  |
|  | Presentation: endpoints, pages     |  |
|  +------------------------------------+  |
|          | (2) PlaceOrderAsync()         |
|          v                               |
|  +------------------------------------+  |
|  | Business: BookingService, rules    |--+--> Blob
|  +------------------------------------+  | (5) PDF
|          | (3) AddAsync(order)           |
|          v                               |
|  +------------------------------------+  |
|  | Data: repositories, EF Core        |  |
|  +------------------------------------+  |
+------------|-----------------------------+
             | (4) one SQL transaction
             v
     +--------------------+
     | Azure SQL Database |
     |   sqldb-melapass   |
     +--------------------+
     (6) the result travels back up to the fan
```

Read it from the top:

1. The request enters the single process and arrives at the presentation layer.
2. The endpoint passes it inwards to the business layer.
3. The business layer decides what should happen and asks the data layer to save the order.
4. The data layer is the only part that talks to Azure SQL.
5. The business layer also writes the ticket PDF to Blob Storage.
6. Finally, the answer goes back up through the same layers to the fan.

> **Neha:** "All the arrows point down. How does the answer come back up, then?"
>
> **Arjun:** "It returns, as from any method call. The arrows say who may **call** whom. The data layer never calls the business layer."

### The same flow in code

Here is that flow in C# on .NET 10. It is shortened to show the layers, not every detail.

```csharp
// PRESENTATION LAYER: a minimal API endpoint. It only speaks HTTP.
app.MapPost("/orders", async (PlaceOrderRequest req, BookingService booking) =>
{
    var result = await booking.PlaceOrderAsync(req.EventId, req.SeatIds, req.FanId);
    return result.Ok
        ? Results.Created($"/orders/{result.OrderId}", result)   // 201 to the fan
        : Results.Conflict(result.Reason);                       // e.g. seat taken
});

// BUSINESS LAYER: the rules. No HTTP and no SQL in here.
public class BookingService(IOrderRepository orders, ISeatRepository seats)
{
    public async Task<PlaceOrderResult> PlaceOrderAsync(int eventId, int[] seatIds, int fanId)
    {
        var alreadyBought = await orders.CountTicketsAsync(fanId, eventId); // limit is per fan per event
        if (seatIds.Length + alreadyBought > 6) return PlaceOrderResult.Fail("Max 6 tickets per fan");
        if (!await seats.AreFreeAsync(eventId, seatIds)) return PlaceOrderResult.Fail("Seat taken");
        var order = Order.Create(eventId, seatIds, fanId);  // works out the total in £
        await orders.AddAsync(order);                       // ask the data layer to save
        return PlaceOrderResult.Success(order.Id);
    }
}

// DATA LAYER: talks to Azure SQL through EF Core 10. No business rules here.
public class OrderRepository(MelaPassDb db) : IOrderRepository
{
    public async Task AddAsync(Order order)
    {
        db.Orders.Add(order);          // EF Core tracks the new row
        await db.SaveChangesAsync();   // one transaction to Azure SQL
    }
}
```

Each block has one job:

- If Mohan changes the ticket limit from six to eight, only the business layer changes.
- If Pooja needs a different response shape for the mobile app, only the presentation layer changes.
- If the team later moves seat data to another database, only the data layer changes.

> **Watch out!** "Check the seats are free, then save" has a gap. Two fans can both see a seat as free in the same millisecond. Real booking code closes that gap with a unique constraint (database rule: no duplicates) or a row lock in the database, so the second save fails safely. [Chapter 8](#arch-data-workflow-patterns) and [Databases Ch 4 · Concurrency, locking and deadlocks](#db-concurrency) explain more.

### Where the layers live in the solution

Amit's layout is simple and ordinary on purpose:

| Project | Layer | May reference |
|---|---|---|
| `MelaPass.Web` | Presentation | `MelaPass.Domain` |
| `MelaPass.Domain` | Business | Nothing that knows about HTTP or SQL (just interfaces like `IOrderRepository`) |
| `MelaPass.Data` | Data | `MelaPass.Domain` (to implement its interfaces) and EF Core |

The `Web` project connects everything at start-up with dependency injection (the app supplies each class with what it needs). So the business layer gets a real `OrderRepository` while running, but only ever sees the `IOrderRepository` interface.

There is a problem hidden in that sentence. To register `OrderRepository`, `Web` must reference `Data`. Once it does, nothing stops an endpoint from asking for `MelaPassDb` directly and skipping the business layer. Project references can enforce "Domain never sees SQL". They cannot enforce "Web never sees SQL". There are two common fixes:

- move the connecting code into a small start-up project, which is the only one that references everything;
- add an **architecture test** to the build. It fails if any type in `MelaPass.Web`, other than the start-up code, uses a type from `MelaPass.Data`.

> **Mini-challenge:** the per-fan limit in `PlaceOrderAsync` counts the fan's existing tickets, then saves. A fan with four tickets opens two browser tabs and buys two seats in each, at the same moment. What can happen, and which layer must close the gap?

<details><summary>Answer</summary>

Both requests count four. Both see "4 + 2 = 6, fine". Both save, and the fan ends up with eight.

It is the same check-then-act race (the gap between checking and saving) as the seat check. The business layer states the rule. But when requests run at the same time, only the database can enforce it.

It can lock the fan's row for that event, or run a serialisable check (one at a time) inside the same transaction as the save. The business layer still owns the rule. It just needs help from the data layer to make it hold.

</details>

> **Interview tip:** An interviewer may ask, "what is the weakness of classic layering?" A strong answer is: "In the textbook version the business layer depends on the data layer, so database details move upwards. Hexagonal and clean architecture turn that dependency round, so the rules sit in the middle." Then link it to a real example. [Design Patterns Ch 1](#dp-layered-hexagonal-clean) explains this in detail.

### What goes wrong (two failure cases)

**Failure 1: the database is slow.** Suppose a heavy sales report runs against `sqldb-melapass` during a ticket drop. Step 4 now waits. Each waiting request holds a thread and a database connection.

**Every** feature shares the same process and the same connection pool. So the home page, the event page and sign-in all slow down too, even though they have nothing to do with the report. One busy feature becomes everyone's problem.

**Failure 2: one feature crashes the process.** Step 5 runs inside the same process as checkout. If the PDF code leaks memory, or throws an error that nobody catches on a background thread, the **whole app** restarts.

Every fan in the middle of checkout gets an error. In the curry house, a fire in the tandoor (clay oven) closes the bar too. This is called **shared fate**: parts that share a process share each other's bad days.

Remember this one. It is exactly what happened in month 9.

**The everyday analogy:** a block of flats with one shared water tank. When one flat leaves a tap running, every flat's water pressure drops. When the tank is empty, everybody's shower stops, including the people who were careful.

#### Failure 1 in numbers: the connection pool runs dry

Each App Service instance keeps a **pool** of open database connections. SqlClient's default maximum is 100 for each connection string. Little's Law tells you how many are in use: requests per second × how long each one holds a connection. Illustrative numbers for one instance during a drop:

| | Requests a second | Time holding a connection | Connections needed | Pool of 100 |
|---|---|---|---|---|
| Normal drop | 400 | 20 ms | 8 | Plenty spare |
| Report running, every query slower | 400 | 300 ms | 120 | All used: 20 requests wait for a connection |

The report did not use 100 connections. It made every **other** query slower. So ordinary requests held their connections longer, and the shared pool did the rest. A request that is waiting for a connection gives up after the connection timeout (15 seconds by default). The error looks nothing like "a report is running".

> **Boundary check:** shared fate is the price of sharing, and sharing is also the monolith's greatest strength. You can reduce the damage inside one process (separate pools, timeouts, limits on background work). But you cannot remove it. Only a separate process does that, and that is the choice Chapter 2 makes.

**Edge cases and exceptions:**

- **Not every exception (error) kills the process.** An exception inside a request becomes a `500` for that one fan. An unhandled exception on a background thread that you started yourself can end the whole process. Wrap background work in its own try-and-log.
- **Running out of threads looks like a slow database.** Code that blocks on async calls (`.Result`, `.Wait()`) keeps threads busy while it waits. Under load, the thread pool runs short and every request waits, even ones that never touch SQL.
- **The restart loop.** When a crashed instance comes back, it is cold (not yet warmed up), and the waiting crowd arrives at once. It can fail again before it is warm. That is exactly the 10:02 loop in month 9.

> **Try this yourself:** Open any web app you have written. Pick one endpoint and write down which layer each line belongs to. If one method mixes HTTP status codes, business rules and SQL, you have found the first thing to tidy.

## The Microsoft / Azure Stack

The setup is small on purpose: one web app, one database and a few helpers.

### Mapping each part to Azure

Here is every part from the flow, with the Azure service MelaPass picked, why, and what else would have worked.

| Component in the flow | Azure service (MelaPass name) | Why this one | Alternative |
|---|---|---|---|
| The whole app (all three layers) | **Azure App Service**, Linux, `app-melapass-web-prod-uks` in `rg-melapass-prod-uks` | Web hosting that Azure manages for you. You send your code and get HTTPS, scaling, deployment slots and health checks without touching a server. Very good for one ASP.NET Core app. | Azure Container Apps if you already use containers. A virtual machine only if you need full control of the operating system. |
| The database | **Azure SQL Database**, server `sql-melapass-prod-uks`, database `sqldb-melapass` | Relational (table-based) data (fans, events, seats, orders) with real transactions. Azure manages backups, updates and high availability. EF Core 10 supports it well. | Azure Database for PostgreSQL flexible server, if the team knows Postgres better. |
| Ticket PDFs and event images | **Azure Blob Storage** in storage account `stmelapassproduks` | Cheap, safe storage for files. Keeps big files out of the database. | Store PDFs in SQL (don't: it makes the database and backups much bigger). |
| Secrets (card partner API key, email key) | **Azure Key Vault** `kv-melapass-prod-uks` | Secrets stay out of code and settings files. The app reads them with its **managed identity**, so there is no password to leak. | App Service app settings with Key Vault references (which still point at Key Vault). |
| Logs, traces and alerts | **Application Insights** `appi-melapass-prod-uks`, backed by **Log Analytics** `log-melapass-prod-uks` | One place to see requests, failures, slow SQL calls and memory. Suresh's alerts start here. | Any backend that works with OpenTelemetry. |
| Sign-in for the app to Azure SQL | **Managed identity** with **Microsoft Entra** authentication | No SQL passwords in connection strings. | SQL logins (avoid in new designs). |
| Entry point and caching for static files (added later) | **Azure Front Door** `afd-melapass` | Global entry point, TLS (encryption), WAF (web firewall) and caching for images and scripts. Not needed on day one. | App Service's own front end on day one, which is what MelaPass used. |

> **Sunita:** "Two instances from the first day? We don't have a single customer yet."
>
> **Arjun:** "One of them will restart one day, and it won't ask you when. Then the other one goes on selling."
>
> **Suresh:** "And I go on sleeping."

> **Why Azure SQL, and not Cosmos DB?** A sale changes the seat, the order and the payment together, or not at all. Azure SQL does that in one transaction. In Cosmos DB, a normal transaction ends at one partition key value. The organisers also want reports with joins, and SQL is made for them. **I'd change when** one kind of data is always read whole by one key, at a huge scale. [Duel in detail](#why-sql/h-sql-or-nosql)

Here are the choices Arjun cares about most:

- **App Service, not a VM (virtual machine).** With a VM you update the operating system, set up IIS or a reverse proxy, and set up TLS yourself. App Service does all of that. For a team of four, this saves weeks.
- **Two instances, not one.** Even at launch, the App Service plan runs at least two instances. If one instance restarts during a deployment or an Azure update, the other keeps serving fans. App Service shares the traffic between them automatically.
- **Deployment slots.** The team deploys to a `staging` (test) slot, warms it up, then **swaps** it into production (live). The swap is almost instant. Swapping back is the rollback (undo) plan.
- **Stateless web tier.** No session data is kept in the web server's memory. Sign-in uses cookies and tokens, so any instance can serve any request. For example, a fan opens the seat map on one instance and pays on the other. So adding more copies is as easy as moving a slider, not a project.

> **Boundary check:** two instances protect you when **one instance** fails. They do not protect you from bad code (both run the same build) or from a region outage (both are in UK South). A slot swap swaps the **app**, never the **database**. Production and staging share `sqldb-melapass`. So any change to the database structure is live for both as soon as it runs.

> **Why App Service, and not Kubernetes?** Four people have six weeks for one web app on two instances. App Service takes the plain code and gives them slots and HTTPS. With AKS, they'd first learn a cluster, and then update it about every four months. Kubernetes shows its strength with many services and people who run it. **I'd change when** there are dozens of services and a platform team. [Duel in detail](#why-app-service/h-app-service-or-kubernetes-aks)

**Edge cases and exceptions:**

- **Settings that must not swap.** Some settings belong to the slot, not the code. An example is a setting that points staging at a test payment account. Mark these as slot settings ("sticky"). If not, they move into production with the swap.
- **A warm-up that does not warm up.** A swap warms the staging slot by calling it before moving traffic. If the warm-up path does not touch the database or load the heavy code, the first real fans still pay the start-up cost. Point the warm-up at a page that does real work.

> **Mini-challenge:** a release renames `Seats.Status` to `Seats.State`. The pipeline deploys to `staging`, runs the EF Core migration, warms up, and swaps. The swap goes perfectly. Why did production show errors for the four minutes before the swap?

<details><summary>Answer</summary>

The migration ran against the **shared** database while production was still running the old code, which queries `Status`. For those four minutes, every seat query in production failed. Slots let you undo code changes, not database structure changes.

Use expand and contract instead: add `State`, write both, switch reads, and remove `Status` in a later release ([Databases · Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases)).

</details>

> **Aha!** Look at what is **not** on the list: no message broker, no API gateway, no Kubernetes, no service mesh. Each of those solves a real problem, but MelaPass does not have those problems yet. The best architecture for month 0 is the one with the fewest moving parts that still does the job.

### The reference architecture

```mermaid
flowchart LR
  fans["Fans on web and mobile"]
  venues["Venue gate scanners"]
  subgraph rg["rg-melapass-prod-uks, UK South"]
    app["Azure App Service<br/>app-melapass-web-prod-uks<br/>presentation, business, data"]
    sql["Azure SQL Database<br/>sqldb-melapass"]
    st["Storage Account<br/>stmelapassproduks"]
    kv["Key Vault<br/>kv-melapass-prod-uks"]
    appi["Application Insights<br/>appi-melapass-prod-uks"]
    log["Log Analytics<br/>log-melapass-prod-uks"]
  end
  partner["Card payment partner"]
  fans -->|"HTTPS"| app
  venues -->|"HTTPS scan API"| app
  app -->|"EF Core, managed identity"| sql
  app -->|"ticket PDFs and images"| st
  app -->|"read secrets"| kv
  app -->|"telemetry"| appi
  appi --> log
  app -->|"take payment"| partner
```

Everything MelaPass runs is in one resource group in UK South. Fans and venue scanners both talk to the same App Service app. Only the app touches the database, the storage account and Key Vault, and it uses its managed identity for all three.

Application Insights collects telemetry (health and usage data) and stores it in the Log Analytics workspace.

### Build it: the baseline with the Azure CLI

This is roughly Amit's first-day script. It:

- creates the App Service plan and web app;
- turns on a managed identity;
- creates an Azure SQL server that only accepts Microsoft Entra sign-in.

**Shape only — check the current docs** for exact flags and runtime names.

```bash
# 1. Variables: fixed names from the MelaPass canon
RG=rg-melapass-prod-uks; LOC=uksouth
az group create --name $RG --location $LOC

# 2. An App Service plan on Linux with two instances (one is never enough)
az appservice plan create --name asp-melapass-prod-uks --resource-group $RG \
  --is-linux --sku P1V3 --number-of-workers 2

# 3. The web app itself, running .NET 10 (check the runtime string)
az webapp create --name app-melapass-web-prod-uks --resource-group $RG \
  --plan asp-melapass-prod-uks --runtime "DOTNETCORE:10.0"

# 4. Give the app a managed identity, so it never needs a password
az webapp identity assign --name app-melapass-web-prod-uks --resource-group $RG

# 5. Azure SQL server with Microsoft Entra-only sign-in, then the database
az sql server create --name sql-melapass-prod-uks --resource-group $RG \
  --location $LOC --enable-ad-only-auth \
  --external-admin-principal-type Group \
  --external-admin-name "melapass-sql-admins" --external-admin-sid <group-object-id>
az sql db create --name sqldb-melapass --server sql-melapass-prod-uks \
  --resource-group $RG --edition GeneralPurpose --family Gen5 --capacity 2

# 6. A staging slot for safe deployments and instant rollback
az webapp deployment slot create --name app-melapass-web-prod-uks \
  --resource-group $RG --slot staging
```

After this, two small steps remain, both done once:

1. Create a contained database user (a user that exists only in this database) in `sqldb-melapass` for the app's managed identity.
2. Point the app's connection string at the server with `Authentication=Active Directory Default`.

The App Service plan name `asp-melapass-prod-uks` and the two-vCore General Purpose database size are examples. Pick sizes from load tests, not guesses. Microsoft Learn says the vCore purchasing model is the recommended one for new databases.

> **Boundary check:** with `--enable-ad-only-auth`, the app cannot reach the database at all until that contained user exists. So if a first deploy "can't log in", it usually means step two above was skipped, not that managed identity is broken. Also, this script builds one region with no zone redundancy (no copies in separate data centres). It is a sensible starting point for month 0, not a disaster-recovery plan.

> **Try this yourself:** Run steps 1 to 4 in your own subscription with your own names. Deploy the default `dotnet new webapi` template, and open the app's URL. Then delete the resource group, so you do not pay for resources you are not using.

> 🔗 **Deep dive:** Production settings for each service are in the Azure Services Field Guide: [Azure App Service](#azs-compute/h-azure-app-service) and [Azure SQL Database](#azs-databases/h-azure-sql-database). For a full Bicep template of a monolith, see [Services Ch 1 · Infrastructure as code from day one](#services-monolith/h-infrastructure-as-code-from-day-one).

## Real-World Use Case

### The six-week MVP that sold the Holi Colour Run

**The problem.** In month 0, MelaPass had no product, no customers and a fixed deadline. Three festival organisers wanted to start selling in six weeks. Sunita needed something that worked, cost little, and could change every day as organisers asked for new things.

**The choice.** Arjun and Amit agreed on a layered monolith on App Service and Azure SQL. They wrote three rules on the whiteboard:

1. Layers: `Web` calls `Domain`, `Domain` calls `Data` through interfaces, never the other way.
2. No business rule outside `Domain`. If Neha finds herself writing `if (tickets > 6)` in an endpoint, she moves it.
3. Everything in infrastructure as code (setup written as files) from day one, so a broken environment can be rebuilt in minutes.

Neha asked the obvious question during the second week.

> **Neha:** "If one big app is so good, why does anyone split things up?"
>
> **Arjun:** "Because 'good' depends on your size and your traffic. A family car is perfect for a family. It's a terrible bus. Right now we're a family. We'll know we've become a bus when the car starts to struggle, and we'll have the data to prove it."

**The outcome.** Some illustrative numbers from the first months:

| Measure | Month 2 (launch) | Month 6 |
|---|---|---|
| Developers | 4 | 8 |
| Deploys per week | 10 to 15 (small, frequent) | 4 to 6 |
| Peak load | About 1,800 tickets in the first hour of the Holi Colour Run | About 6,000 tickets in the first hour of a summer drop |
| App Service instances | 2 | 2 normally, 4 during drops |
| Time to add a feature like "gift a ticket" | 2 days | 4 days |
| Outages caused by architecture | 0 | 0 |

The monolith did its job:

- One codebase meant Amit could rename a class, and the compiler found every use.
- One database meant that buying a ticket, marking a seat as sold and recording the payment happened in **one transaction**. A sold seat with no order was not possible.
- One deployment meant one pipeline, one log stream and one thing to roll back.
- Suresh had one dashboard to watch.

But look at the month 6 column. Deploys per week **went down** as the team grew, and features took longer. These were the first small warning signs. We will come back to them in "Month 9: when one app starts to hurt" below.

> **Mini-challenge:** between month 2 and month 6 the team **doubled**, but deploys per week fell by more than half. Nothing crashed. Name three things inside one codebase that could explain it, and say which number you would watch to see the trend early.

<details><summary>Answer</summary>

Any three of these:

- more merge conflicts in shared files such as `BookingService.cs`;
- a longer build and test run, so people group changes together;
- more people must agree before a release, because every deploy ships everyone's work;
- a habit of stopping deploys before drops;
- fear, because one bad change can take down checkout.

Watch **lead time** (from commit to production) and deploys per developer per week. Both get worse slowly, long before an outage makes the problem obvious.

</details>

### The same pattern elsewhere

Most small online shops, booking sites and internal business apps start exactly like this: one web app, one relational database and a storage area for files. Many of them never need to change. For example, a small theatre that sells its own tickets may be happy with one app for ever. Their team and traffic stay small enough for one well-organised app to handle easily for years.

## Trade-offs (Pros & Cons)

> **Sunita:** "It's cheap, it's simple, and it's fast. What are you not telling me?"
>
> **Arjun:** "That you pay later. When checkout needs more room, you also buy more room for the reports."

Most of the right column doesn't hurt on day one. Read it as a list of things to watch.

| Area | Pros | Cons |
|---|---|---|
| **Cost** | Cheapest to run: one App Service plan, one database. Cheap at low use. | You scale **everything** together. A busy checkout means paying for more copies of the reports code too. |
| **Complexity** | Lowest. One codebase, one build, one deployment, one database structure. A new developer can run it on their own computer in minutes. | Complexity grows **inside** the codebase. Without discipline, layers mix and it becomes a "big ball of mud". |
| **Latency** | Calls between parts are method calls inside one process, measured in nanoseconds. No network steps that can fail. | One slow part (a heavy query, a big PDF) can slow every request, because they share threads, memory and connections. |
| **Data consistency** | Real ACID (safe, all-or-nothing) transactions across the whole business. Easy to keep data correct. | One database becomes a single, shared slow point and a single point of failure. |
| **Team skills** | Any web developer can work on it. No distributed-systems knowledge needed. | Above about 8 to 10 developers in one codebase, people get in each other's way: merge conflicts, slow builds, "who owns this?" |
| **Operations** | One thing to monitor, one log stream, one stack trace. You debug with a breakpoint (pause point). | Shared fate: one crash or leak takes down everything. Every change, even one line, needs a full redeploy. |
| **Scaling** | Scaling out is easy if the app is stateless: add App Service instances. | You cannot scale one busy feature on its own. Features that use a lot of memory or CPU force you to scale the whole app. |

**Use it when:**

- You are starting a new product and do not know your boundaries yet.
- The team is small (roughly one to eight developers) and works closely together.
- Strong consistency (data always correct) matters and most data changes touch several tables at once.
- Traffic is modest or easy to predict, or the whole app grows evenly with load.
- You want the lowest cost and the fewest moving parts to run.

**Avoid it when (or start planning to move on when):**

- Several teams need to release on their own and keep blocking each other.
- One feature has very different scaling needs from the rest (for example, PDF creation jumps during a drop while everything else is quiet).
- A failure in a small feature keeps taking down an important one, and separation inside the process is not enough.
- Deploys have become rare, slow and frightening, so the business waits for engineering.
- Different parts really need different technology, such as a document database for one feature and relational data for another.

**Rule of thumb:** Start with a well-layered monolith. Make it modular (split into clear modules). Split it only when you can name the exact problem that a split will fix. For example, "the PDF code stops checkout" is a problem. "Everybody has services now" isn't.

> 🔗 **Deep dive:** For how far a monolith can scale before you split it, see [Services Ch 1 · Scaling a monolith: how far can it go?](#services-monolith/h-scaling-a-monolith-how-far-can-it-go). For a checklist with scores, see [Services Ch 1 · The tipping-point scorecard](#services-monolith/h-the-tipping-point-scorecard).

## From monolith to layers to modular monolith

People often mix up "monolith", "layered", "N-tier" and "modular monolith". These words answer two different questions:

- **How is the code organised inside?** (one big mass, layers across, or modules from top to bottom)
- **In how many separate places does it run?** (tiers)

### Logical layers vs physical tiers

A **layer** is a box in your code. A **tier** is a box in your infrastructure (machines and services). You can put several layers in one tier, and that is normal.

```text
 LOGICAL LAYERS (code)        PHYSICAL TIERS (where it runs)

 +----------------+          +-------------------------+
 | Presentation   |---+      | Tier 1: App Service     |
 +----------------+   |      | all three layers run    |
 | Business       |---+----> | here, in one process    |
 +----------------+   |      +-------------------------+
 | Data access    |---+                  |
 +----------------+                      | SQL over TLS
                                         v
                             +-------------------------+
                             | Tier 2: Azure SQL       |
                             +-------------------------+
```

On the left are MelaPass's three **logical** layers. On the right are its two **physical** tiers. All three layers run together in tier 1, the App Service app. The database is tier 2. So MelaPass is "three layers, two tiers".

> **Neha:** "Wouldn't it be more 'proper' to put the business layer on its own server? Three layers, three tiers?"
>
> **Arjun:** "That's what classic N-tier did in the 2000s: web servers, application servers, database servers. Sometimes there was a good reason, like a firewall between the web servers and the business logic. But each extra tier adds a network hop (one more trip over the network). That adds latency (delay), a new way to fail, and another thing to deploy and secure. Split tiers when you have a reason, such as security zones or very different scaling needs, not because the diagram looks neater."

> **In plain English:** Layers are about keeping code tidy. Tiers are about where it runs. More tiers means more trips over the network, so add them only for a real reason.

**The everyday analogy:** move the curry house's kitchen into a separate building across the road. The menu and recipes do not change at all. But now every order needs a person to run across the traffic. On a rainy Friday, those runners become the slow point.

#### Worked example: what a third tier would have cost at checkout

Suppose Amit had put `BookingService` on its own App Service app. One `PlaceOrderAsync` makes several calls across the old layer line: check the fan's limit, check the seats, price the order, save it (illustrative):

| | Three layers, two tiers (what MelaPass built) | Three layers, three tiers |
|---|---|---|
| Calls from the web code into business code per order | 1 method call | 1 HTTP call |
| Cost of that call | Much less than a microsecond | About 1 to 2 ms inside one region, plus serialisation (turning data into a message) |
| If business code calls back to web code for anything | Free | A second network trip, and a sign of bad design |
| New things to deploy, secure and monitor | None | A second app, its identity, its network rules |
| New ways to fail | None | Timeouts, DNS, TLS, different versions on the two tiers |

One extra millisecond is nothing on its own. The real cost is **chattiness** (too many small calls). An interface made for calls inside one process ("get the seat, now get the price, now get the fan") makes dozens of calls per request. When you split tiers, each one becomes a trip over the network.

> **Boundary check:** a separate tier is worth it for three reasons:
>
> - a security zone (code that must be behind an extra firewall);
> - very different scaling (a part that uses a lot of CPU and would otherwise force the whole app to scale up);
> - a different runtime.
>
> Tidiness alone is never a reason. Layers are for tidiness.

### Three shapes of "one app"

```text
 SINGLE-TIER       LAYERED (N-TIER)    MODULAR MONOLITH
 +----------+      +--------------+    +-----+-----+-----+
 | UI,rules |      | Presentation |    | Cat | Book| Pay |
 | and SQL  |      +--------------+    +-----+-----+-----+
 | all mixed|      | Business     |    | UI  | UI  | UI  |
 | together |      +--------------+    | BL  | BL  | BL  |
 +----------+      | Data         |    | DA  | DA  | DA  |
                   +--------------+    +-----+-----+-----+
 one blob          split by job        split by business
                   (horizontal)        area, then by job
```

Read the three pictures from left to right.

- A **single-tier monolith** mixes everything. One method builds HTML, applies a discount and runs SQL.
- A **layered** app cuts the same code across, by technical job.
- A **modular monolith** first cuts the app from top to bottom, by **business area** (here: Catalogue, Booking, Payments). Then, inside each module, it keeps the usual layers (UI, business logic, data access).

The modular monolith is still **one deployment**, but with walls between the modules.

### Side by side

| | Single-tier monolith | Layered (N-tier) monolith | Modular monolith |
|---|---|---|---|
| **Code is split by** | Nothing, or by page | Technical job: presentation, business, data | Business area first (Catalogue, Booking, Payments), then layers inside each |
| **Deployed as** | One unit | One unit (layers may sit on separate tiers) | One unit |
| **Database** | One, used from anywhere | One, used only through the data layer | One server, but each module owns its own tables or schema (group of tables) |
| **Where a change goes** | Anywhere. Hard to predict. | Often in all three layers at once ("add a field" touches every layer) | Mostly inside one module |
| **Team fit** | One or two people | A small team, roughly up to 8 | Several small teams, each owning a module |
| **Failure isolation** | None | None while running | None while running, but much cleaner lines to split later |
| **Typical Azure shape** | One App Service app with SQL written inside the pages | One App Service app plus Azure SQL | One App Service or container app plus Azure SQL with a schema per module |
| **Path forward** | Tidy it into layers | Regroup layers into modules | Move modules out into services, one at a time |

> **Aha!** Layered and modular do not compete. A modular monolith is usually **layers inside modules**. The big change is that the first cut is by **business** ("booking"), not by **technology** ("data access"). The code for one business area usually changes together. The code in one technical layer usually does not.

### Why the modular monolith is the stepping stone

Arjun calls the modular monolith "microservices with the training wheels on". You get most of the design benefits of services: clear owners, small areas of change, and clear contracts (agreed rules) between modules. You do not pay for networks, distributed transactions or many deployments.

And if you ever need to split, each module is already shaped like a service, with a clear edge.

The rules that make it work are easy to say and hard to keep:

1. A module only talks to another module through a **public interface** (for example `IPaymentsModule`), never by reaching into its classes.
2. A module never reads another module's **tables**. If Booking needs a payment status, it asks Payments.
3. Architecture tests in the build fail if someone breaks rule 1 or 2.

**The everyday analogy:** a row of terraced (joined) houses. Each house has its own front door, kitchen and post box, but they share one roof and one base. Neighbours knock on the door and do not climb through the window. If one day you want to move a house to another street, its walls and doors are already in the right places. But a fire in one terraced house is stopped by the wall between houses. A modular monolith has no such wall while running. Every module still shares one process.

#### Worked example: Payments becomes a module

In month 9, before anything leaves the app, Amit builds the first module wall around Payments:

1. All payment classes move into `MelaPass.Payments`. Only one type is public: `IPaymentsModule`, with `ChargeAsync(orderId, amount)` and `RefundAsync(orderId)`.
2. The `Payments` table moves into its own SQL schema, `payments`, and only the Payments module's `DbContext` maps it.
3. An architecture test fails the build if any other project uses a type from `MelaPass.Payments` other than `IPaymentsModule`.
4. The first build after the move fails in 11 places (illustrative). This is Booking code that read `Payments.Status` directly. Each place is rewritten to ask `IPaymentsModule`.

Those 11 failures are a gift. Each one is a hidden link that would have become a broken network call when you move the module out. Fixing them inside one process takes only minutes each.

> **Boundary check:** a modular monolith separates the **design**, not the **running app**. Every module still shares one process, one memory, one thread pool and one deploy. It makes the road to services shorter. It does not travel the road for you.

**Edge cases and exceptions:**

- **One transaction across two modules.** It is tempting, because it works: Booking and Payments can commit together in one `SaveChanges`. But each such transaction must later become a saga when you move a module out. Allow it only when you know this, and keep a list of each one.
- **EF Core navigation properties cross the walls without you noticing.** `Order.Payment.Status` joins data across modules. Keep only IDs across module boundaries, never object references.
- **The "shared" module that grows.** A `Common` project that every module references becomes the new big ball of mud. Keep only technical helpers in it, never business rules.

> **Mini-challenge:** suppose Amit had built a perfect modular monolith from month 0, with a separate Fulfilment module for PDFs. Would the month-9 outage have happened?

<details><summary>Answer</summary>

Yes, in exactly the same way. The static PDF cache would still be in the one shared process. It would fill the one shared memory and restart checkout with it.

Modules separate **code**, not **memory**. The modular monolith would have changed the **next** step: moving Fulfilment out into `tickets-worker`. That would have taken days instead of weeks, because the wall and its contract were already there.

</details>

> 🔗 **Deep dive:** [Design Patterns Ch 2 · Modular monolith](#dp-modular-monolith-ddd/h-pattern-modular-monolith) explains module contracts and architecture tests in detail. [Services Ch 2 · The middle path: the modular monolith](#services-breaking-monolith/h-the-middle-path-the-modular-monolith) shows one being built step by step.

## Month 9: when one app starts to hurt

> [!CAUTION]
> A bigger server does not fix a memory leak. It only fills up more slowly, so the crash still comes later.

**Month 9. Wednesday. 10:00. The Diwali on the Common drop.**

It is the biggest festival MelaPass has ever sold. About 40,000 fans arrive in the first minute. Here is the morning again, this time through Suresh's dashboards in Application Insights.

**10:00.** Tickets go on sale. The event page is slow but still works. Orders start to come in.

**10:01.** Memory on every App Service instance goes up in a straight line. The .NET garbage collector (the part that frees unused memory) runs almost all the time. Response times jump from 300 milliseconds to several seconds.

> **Neha:** "Why doesn't it throw the old things away?"
>
> **Suresh:** "It's trying. But something is still holding on to them."

**10:02.** Memory is full. The app restarts. The ticket-PDF code runs in the same process as everything else, so **checkout restarts with it**. Fans in the middle of paying see an error page. Their browsers try again, and these retries reach an app that is still starting.

**10:02 onwards.** The app comes back, fills up again and restarts again. This slow, painful loop goes on until Amit finds the cause and releases a hotfix (urgent fix) later that morning. The festival still sells out, but slowly. Many fans who were thrown out of checkout post angry messages.

### What actually went wrong

In month 7, a developer working on ticket delivery added a "reprint my ticket" feature. To make reprints instant, they kept every ticket PDF in a **static in-memory dictionary** (a list in the app's memory that is never cleared).

It seemed harmless. On a normal day it was: the weekly deploy restarted the app before the cache grew large. On drop day, thousands of orders a minute filled that dictionary with PDFs of about 1.5 MB each. Nothing ever removed them.

The developer did nothing unusual. The **system** allowed a "nice to have" feature to share memory with the most important feature in the company. That is shared fate.

**Edge cases and exceptions:** caches that grow without limit are the most common leak, but there are similar ones to know.

- **A cache with no size limit or expiry** (end time). Any `static` dictionary that stores things users create (orders, sessions, search words) grows with traffic. Use a cache with a size limit and expiry, such as `IMemoryCache` with `SizeLimit` set, or a shared cache outside the process.
- **Event handlers that are never removed.** An object that subscribes to a long-living event stays in memory as long as the event's owner does. In a memory dump it looks like a cache leak, and you find it the same way.
- **Large objects.** In .NET, objects of about 85 KB or more go on the large object heap (a separate memory area), which is cleaned less often. A 1.5 MB PDF is always one of them. So thousands of them fill memory faster than the same total size in small objects.

```mermaid
sequenceDiagram
  participant Fan as Fans
  participant Web as app-melapass-web-prod-uks
  participant Pdf as Ticket PDF code
  participant Mem as Shared memory
  participant SQL as Azure SQL Database
  Fan->>Web: Buy tickets, thousands per minute
  Web->>SQL: Save order and seats
  Web->>Pdf: Make the ticket PDF in the same request
  Pdf->>Mem: Keep the PDF in a static cache forever
  Note over Mem: Memory climbs on every instance
  Fan->>Web: More fans arrive
  Web->>Mem: Garbage collector runs non-stop
  Web-->>Fan: Responses take several seconds
  Note over Web: About two minutes in, the app restarts
  Web-->>Fan: Checkout errors, then the loop repeats
```

It's a chain, and the first link looks harmless:

- Every purchase also created a PDF.
- Every PDF stayed in shared memory.
- Memory filled on every instance at the same time, because every instance ran the same code with the same leak.
- When the app restarted, checkout went down with it.
- Retries from angry fans hit an app that was still warming up.

### "Why not just add a bigger server?"

Neha asked this during the drop. She asks it again at the review on Thursday morning. Everybody asks it first, and it is a fair question.

Giving one machine more CPU and memory is called **scaling up** (or vertical scaling): a bigger server instead of more servers. On App Service, it means moving the plan to a larger size. Scaling up is often the right first step, because you do not need to change code.

It helps when the app simply does not have enough CPU or memory for real work.

> **Arjun:** "A bigger server only fills up more slowly. The crash comes later; it still comes. More copies of the app each have the same leak. We'd be buying a bigger bucket for a tap we can't turn off. Fix the leak first, then ask the real question: why could a reprint feature take down checkout at all?"

| Move | What it means | Helps when | Doesn't help when |
|---|---|---|---|
| **Scale up** | A bigger App Service plan size: more CPU and memory per instance | The app really does not have enough CPU or memory | Memory leaks, slow database queries, locking. Also, there is always a biggest size |
| **More instances** | More copies of the same app (Chapter 2 calls this **scale out**) | The web tier is busy and the app is stateless | Every copy has the same bug and uses the same database |

Here is Arjun's "bigger bucket" in numbers. Say the leak adds about 1 GB a minute to each instance during the drop. Each instance has about 2 GB free when the sale opens. These numbers are illustrative, but they match the two-minute crash.

| Option | Spare memory per instance | Time to crash | What it buys |
|---|---|---|---|
| As it was | 2 GB | about 2 minutes | Nothing |
| Scale up one size, about double the memory | about 4 GB or more | about 4 minutes | Two extra minutes of selling, then the same crash |
| Twice as many instances | 2 GB each, half the orders each | about 4 minutes | The same two minutes, and twice the bill |
| Remove the static cache | 2 GB, stays level | No crash | The fix |

Both ways of scaling make the crash happen later. Neither stops it, because the leak grows with orders, and a drop is nothing **but** orders. Scaling is for real load. A leak is not load.

> **Boundary check:** scaling up is still often the right **first** step. It is fast, needs no code change and gives you time when the load is real. It does not help when the problem is a leak, a lock, a slow query or shared fate. It also has a limit: there is always a biggest plan size. And every step up raises the bill for every hour, not just the busy ten minutes.

The hotfix removed the static cache. But the post-incident review (meeting after the problem) found a set of problems that no single fix could solve:

| Symptom in month 9 | Root cause |
|---|---|
| A PDF memory leak took down checkout | Shared fate: one process, one memory area for every feature |
| The nightly payments job at 02:00 slowed the whole site and woke Suresh at 3 a.m. | Background jobs ran inside the web app and competed with fans for CPU and database time |
| A one-line fix to an email template waited five days | Every change needs a full build and full redeploy, and no deploys are allowed for 48 hours before every drop |
| Merge conflicts in `BookingService.cs` (now 2,400 lines) every day | 12 developers in one codebase, with unclear ownership |
| All the tests took 25 minutes and the pipeline 45 | One build for everything, even when only one area changed |
| The event page and checkout could not be scaled separately | Everything scales together as one unit |

> **Suresh:** "I don't mind getting paged. I mind getting paged for something that has nothing to do with the thing that broke."

> **Mini-challenge:** Sunita asks if any of the six problems can be fixed **this month**, without splitting into services. Pick the one you would fix first inside the monolith, and say how.

<details><summary>Answer</summary>

The 02:00 payments job is the easiest win. Move it out of the web app into a separate process, such as an App Service WebJob on its own plan or a scheduled Azure Function. Point its heavy reads at a readable secondary or replica (copy) of the database instead of the main one.

In days, this removes one source of shared fate, with no change to checkout. It is also a small practice for Chapter 2: the first time a part of MelaPass runs somewhere else.

</details>

Arjun's conclusion is calm.

> **Arjun:** "The monolith didn't fail. It succeeded so well that we outgrew it. Amit's layers make the next step much easier than it would have been. First we build module walls inside the app, so we can see the dividing lines. Then we take out the riskiest pieces, starting with ticket PDFs, and run them on their own."

That is where [Chapter 2](#arch-microservices) begins.

> **War story:** Shared-fate outages like this are among the most common incidents in growing monoliths. The cause is rarely the "important" code. It is usually a cache, a report, an image resizer or a scheduled job added later. Nobody thought it was risky, because it was not on the critical path (the main flow that must work). But it was risky, because it shared the process.

## Common mistakes

> **Neha:** "Which of these would you repair first?"
>
> **Suresh:** "Number 8. The memory told us minutes before the fans did. Nobody was listening."

None of these looks like a mistake on the day you make it. That's why each one stands here with its fix.

1. **Splitting into services on day one "to be ready for scale".** You pay the full cost of a distributed system before you know your boundaries. **Fix:** start with a layered monolith and split when you can name the problem.
2. **Business rules spreading into controllers or stored procedures.** "Max six tickets" ends up in three places, and they do not match. **Fix:** keep every rule in the business layer and make endpoints small.
3. **Putting slow work inside the request.** PDF creation, emails and reports run while the fan waits, and share the request's memory and threads. **Fix:** give slow work to a background worker or queue, even inside a monolith.
4. **Keeping state (data) in the web server's memory.** Sessions or caches in process memory break scale-out and cause leaks. **Fix:** keep the web tier stateless. Use a shared cache such as Azure Managed Redis if you need one, with expiry.
5. **Running only one App Service instance.** Every deploy and every platform update becomes an outage. **Fix:** run at least two instances and deploy through a staging slot.
6. **Mixing up layers and tiers.** Teams split layers across servers "for architecture". This adds delay and failure points and gives nothing back. **Fix:** add a tier only for a clear reason, such as security zones.
7. **Letting everyone connect through the shared database.** Reports, jobs and other tools query any table directly. **Fix:** one data layer, and give reports a read replica or a separate store.
8. **Not watching memory and dependency time** (time spent waiting on other systems). The month-9 leak was visible minutes before it caused harm. **Fix:** set alerts on memory growth, response time and SQL dependency duration in Application Insights.

## Key takeaways

- A **monolith** is one app deployed as one unit. It is the right starting point for most new products.
- **Layers** organise code by job: presentation (HTTP), business (rules) and data (storage). Calls only go inwards.
- A **layer** is a boundary in the code. A **tier** is a boundary in the running system. MelaPass was three layers in two tiers.
- Good designs have **low coupling** (parts do not break when their neighbours change) and **high cohesion** (each part does one clear job).
- **Scaling up** (a bigger server) is a fine first step for real load. But it cannot fix a leak, a lock or shared fate.
- On Azure, the starting setup is **App Service** plus **Azure SQL Database**, with Blob Storage, Key Vault, managed identity and Application Insights around it.
- The monolith's greatest strength is **sharing**: one transaction, one deploy, one log stream, calls inside one process.
- Its biggest risk is also sharing: **shared fate**, where one bad feature takes down everything.
- A **modular monolith** splits by business area first. It is the best stepping stone towards services.
- Split only when you can name the problem: teams getting in each other's way, shared-fate outages, slow deploys or very different scaling needs.

## Check yourself

1. What is the difference between a layer and a tier? Give MelaPass's numbers.

<details><summary>Answer</summary>

A layer is a group of code by job (presentation, business, data). A tier is a physical place where code runs (App Service, Azure SQL). MelaPass had three layers running in two tiers: all three layers in App Service, plus the database tier.

</details>

2. In a layered app, which layer should hold the rule "a fan can buy at most six tickets per event", and why?

<details><summary>Answer</summary>

The business layer. Rules belong in one place. Then they cannot disagree, they can be unit-tested without HTTP or a database, and they can change without touching endpoints or SQL.

</details>

3. Why didn't adding more App Service instances fix the month-9 outage?

<details><summary>Answer</summary>

Every instance ran the same code with the same memory leak, so each one filled up. More instances only make the failure happen later. The real problem was shared fate: the PDF feature shared memory with checkout.

</details>

4. What makes a modular monolith different from a layered monolith?

<details><summary>Answer</summary>

A modular monolith splits the code by business area first (Catalogue, Booking, Payments). It has walls and public interfaces between modules, and keeps layers inside each module. It is still deployed as one unit, but the lines for a future split are already clear.

</details>

5. Name two signals that tell you a monolith is ready to be split.

<details><summary>Answer</summary>

Any two of these:

- several teams blocking each other in one codebase;
- a small feature taking down an important one again and again;
- deploys becoming rare, slow or stopped;
- one feature needing very different scaling from the rest;
- parts that really need different data stores.

</details>

## Where to go deeper

These links are optional. Use them when you want a stricter or longer version of an idea.

- [Design Patterns Ch 1 · Layered vs hexagonal vs clean](#dp-layered-hexagonal-clean): the strict version of layering, and how hexagonal and clean architecture fix its dependency problem.
- [Design Patterns Ch 2 · Modular monolith](#dp-modular-monolith-ddd/h-pattern-modular-monolith): module contracts, bounded contexts (clear business areas) and architecture tests.
- [Services Ch 1 · The humble monolith](#services-monolith): a full monolith build on App Service and Azure SQL, with a different outage story.
- [Services Ch 2 · The middle path: the modular monolith](#services-breaking-monolith/h-the-middle-path-the-modular-monolith): turning a monolith into modules before taking services out.
- [System Design Ch 3 · What "stateless" really means](#sd-scaling/h-what-stateless-really-means): why stateless web tiers are easy to scale out.
- [Azure Services Field Guide · Azure App Service](#azs-compute/h-azure-app-service): production settings for the app tier.
- [Chapter 2 · Microservices architecture](#arch-microservices): what MelaPass did next.

## Next steps

- [Chapter 2 · Microservices architecture](#arch-microservices)
- [The decision matrix, every pattern side by side](#arch-decision-matrix)

## Sources

- Azure Architecture Center, N-tier architecture style: https://learn.microsoft.com/azure/architecture/guide/architecture-styles/n-tier
- Azure Architecture Center, architecture styles overview: https://learn.microsoft.com/azure/architecture/guide/architecture-styles/
- .NET architecture guide, common web application architectures: https://learn.microsoft.com/dotnet/architecture/modern-web-apps-azure/common-web-application-architectures
- Azure App Service overview: https://learn.microsoft.com/azure/app-service/overview
- Azure App Service deployment slots: https://learn.microsoft.com/azure/app-service/deploy-staging-slots
- Managed identities for App Service: https://learn.microsoft.com/azure/app-service/overview-managed-identity
- Azure SQL Database overview: https://learn.microsoft.com/azure/azure-sql/database/sql-database-paas-overview
- Azure SQL purchasing models (vCore and DTU): https://learn.microsoft.com/azure/azure-sql/database/purchasing-models
- Microsoft Entra-only authentication for Azure SQL: https://learn.microsoft.com/azure/azure-sql/database/authentication-azure-ad-only-authentication
- Application Insights overview: https://learn.microsoft.com/azure/azure-monitor/app/app-insights-overview
