---
title: Chapter 1 · Monolithic and layered (N-tier) architecture
track: Architecture Patterns on Azure
date: 2026-12-06
summary: Build MelaPass's six-week MVP as a layered monolith on Azure App Service and Azure SQL Database, learn how presentation, business and data layers work, tell logical layers from physical tiers, and see the month-9 pain that starts the journey to services.
---

## In short

Every architecture journey needs a starting point, and for almost every product that starting point is a **monolith**: one application, built and deployed as one unit, usually with one database. MelaPass started exactly there. Ganesh built the first version in six weeks as an ASP.NET Core app on **Azure App Service** with one **Azure SQL Database**, and it was the right call. Inside that one app he kept the code tidy with **layers**: a presentation layer that speaks HTTP, a business layer that holds the rules, and a data layer that talks to the database. This chapter shows you how that works, why it was smart, and the exact month it started to hurt.

**You will learn:**

- What a monolith is, in plain words, and why "monolith" is not an insult.
- How a layered (N-tier) app works, step by step, from a fan's tap to a row in Azure SQL.
- The difference between **logical layers** (how you organise code) and **physical tiers** (where code runs).
- Two words every architect uses: **coupling** and **cohesion**, and what **scaling up** can and can't fix.
- How to build the baseline on Azure: App Service, Azure SQL Database, Blob Storage, Key Vault and Application Insights.
- How a single-tier monolith, a layered N-tier app and a **modular monolith** compare.
- The warning signs that told MelaPass, in month 9, that one app was no longer enough.

> 🔗 **Deep dive:** This is the friendly front door. For the strict, boundary-focused version of layering, see [Design Patterns Ch 1 · Layered (N-tier) architecture](#dp-layered-hexagonal-clean/h-pattern-layered-n-tier-architecture). For a full monolith build with a different story, see [Services Ch 1 · The humble monolith](#services-monolith).

## The MelaPass moment

**Month 9. Wednesday afternoon. Your third day.**

14:10. The meeting room still smells of this morning's cold chai. On the whiteboard, someone has written the drop's timeline in red marker and circled one line twice: **10:02, app restarted**. Through the glass you can see Ganesh at his desk, scrolling a memory graph that climbs like a ski jump. Ujwala has asked for one sentence she can tell the organisers by five o'clock, and nobody has written it yet.

This morning you watched the **Diwali on the Common** drop from the back of the office (the [story page](#arch-story) tells it minute by minute). About 40,000 fans arrived in the first minute after 10:00. For two minutes the app held. Then a small memory leak in the ticket-PDF code filled the App Service's memory, the app restarted, and **checkout restarted with it**. Fans halfway through paying saw an error page. MelaPass still sold the festival out, slowly and painfully.

Now Sudhir Karnik, the principal cloud architect, has pulled you into a meeting room. He writes "the monolith" in a box on the whiteboard.

> **Sudhir:** "Ganesh didn't do anything wrong. Before we talk about what broke this morning, you need to understand why this design was right when he built it. Most of the mistakes I see in architecture come from people who skip that step. So let me take you back to month 0."

**Month 0. A rented desk above a sari shop in Leicester.**

Ujwala Sabnis has a spreadsheet, a pitch deck and a promise. Three festival organisers have agreed to sell tickets through MelaPass if it is live in time for the spring season. That gives the team **six weeks**.

The team is small. Ganesh Mirajkar is the lead developer. Pournima Lele joined last week, straight out of a coding bootcamp. Rajendra Vaidya looks after operations part-time. Milind Dabholkar writes the feature list on a whiteboard:

- Fans browse events and see seat maps.
- Fans buy up to six tickets per event and pay by card through the card payment partner.
- Fans get a ticket PDF with a QR code by email.
- Venues scan the QR code at the gate.
- Organisers see sales and get paid weekly.

Sudhir Karnik, the principal cloud architect, is advising two days a week. On day one he draws two boxes on the whiteboard and nothing else.

> **Sudhir:** "One web app. One database. That's the architecture."
>
> **Pournima:** "That's it? I read that everyone uses microservices now."
>
> **Sudhir:** "Everyone who has a hundred engineers and ten years of knowing their business, maybe. We have four people and six weeks. We don't know yet which parts of MelaPass will be busy, which will change every week, or where the natural seams are. A monolith lets us find out cheaply. Moving a wall inside one codebase is a refactor. Moving a wall between two services is a migration."

Ganesh agrees, with one condition: the code inside that one app will be **layered**, so that HTTP code, business rules and database code don't get tangled together. He sets up three folders on the first morning: `Web`, `Domain` and `Data`.

Six weeks later, in **month 2**, MelaPass goes live. The first big sale is the **Holi Colour Run**. About 1,800 tickets sell in the first hour (all numbers in this track are illustrative). The app runs on two App Service instances, the database barely notices, and Rajendra sleeps through the night. The whole platform costs less per month than the team's coffee.

Back in the meeting room in month 9, Sudhir taps the box on the whiteboard.

> **Sudhir:** "Seven months later, that same app has over 200,000 lines of code and 12 developers working in it every day. It did its job brilliantly. This morning it showed us its limits. Let's start with the shape Ganesh built, because you can't fix a design you don't understand."

That shape, the **layered monolith**, is the baseline for the whole track. Everything in later chapters is a reaction to something this design does well or badly.

## The Simple Concept

### The analogy: a busy curry house

Picture a popular curry house on a high street. It is **one building**. Inside, the work is split into three areas, and each area has one job:

- **Front of house.** Waiters greet guests, take orders, and bring food to the table. They never cook.
- **The kitchen.** Chefs follow the recipes and the house rules ("no more than six dishes per table at once", "the lamb takes 40 minutes"). They never seat guests.
- **The store room.** Shelves, fridges and freezers hold the ingredients. A store-room assistant fetches what the chef asks for and puts deliveries away.

Orders flow **inwards**: waiter → kitchen → store room. Food flows **back out**. A waiter never walks into the store room to grab a bag of rice, and the store room never decides what goes on the menu.

This one building with three areas is a **layered monolith**:

- **Monolith** means "one building". Everything is under one roof, opens and closes together, shares one front door, one electricity supply and one set of staff toilets.
- **Layered** means "areas with one job each, that only talk inwards".

Where the analogy breaks: in a real curry house, a waiter who strolls into the store room gets noticed and sent back out. In code, nothing physically stops a Razor page from opening a SQL connection. The walls between layers exist only as long as the team (and, ideally, an automated test) keeps them up.

### Mapping the analogy to software

| In the curry house | In MelaPass | What it does |
|---|---|---|
| The building | The App Service app `app-melapass-web-prod-uks` | One deployable unit. It starts, stops and gets updated as a whole. |
| Front of house (waiters) | **Presentation layer**: minimal API endpoints and Razor pages | Speaks HTTP. Checks the request is well-formed, then hands it to the business layer. |
| The kitchen (chefs and recipes) | **Business layer**: `BookingService`, `PricingService` | Holds the rules: ticket limits, prices, refunds, who may do what. |
| The store room (shelves and fridges) | **Data layer**: EF Core repositories | Reads and writes data. Knows tables and SQL, knows nothing about HTTP. |
| The walk-in freezer out the back | **Azure SQL Database** `sqldb-melapass` | Where the data actually lives, safely, when the lights go off. |
| A second branch across town | A second App Service **instance** | An identical copy of the whole building, to serve more guests. |
| A kitchen fire | A memory leak or a crash | Closes the whole building, including the bar that never touched the stove. |

> **In plain English:** A monolith is one app you deploy as one piece. Layers are tidy rooms inside that app, each with one job, that only call inwards.

### Three words you will hear a lot

- **Layer**: a logical group of code with one job. It is about **how you organise code**. Layers live in folders, projects or namespaces.
- **Tier**: a physical place where code runs, such as a server, an App Service plan or a database server. It is about **where code runs**.
- **N-tier**: an older name for "an app split into layers that may run on separate tiers". People often say "N-tier" when they mean "layered", and that's fine in conversation. You'll see the precise difference later in this chapter.

> **Aha!** The kitchen analogy hides the most useful fact about layers. You can **replace a chef** without retraining the waiters, as long as the dish names on the menu stay the same. In software terms, you can rewrite the pricing rules without touching the endpoints, as long as the method the endpoints call keeps its shape. That's why layers make change cheaper.

### Two more words: coupling and cohesion

Architects judge any design, from a single class to a whole platform, with two words.

- **Coupling** is how much one part breaks when another part changes. In the curry house, if changing the rice supplier forces every waiter to learn new table numbers, the waiters and the store room are **tightly coupled**. Low coupling is good: you can change one area without touching the others.
- **Cohesion** is how well the things inside one part belong together. A kitchen that cooks, and only cooks, has **high cohesion**. A kitchen that also does the accounts and hands out parking permits has low cohesion. High cohesion is good: everything about one job is in one place.

| | Good | Bad |
|---|---|---|
| **Coupling** (between parts) | Low: the business layer only knows the data layer's interface, not its tables | High: a page reads SQL tables directly, so a column rename breaks the page |
| **Cohesion** (inside one part) | High: every pricing rule lives in `PricingService` | Low: pricing rules are spread across endpoints, stored procedures and a nightly job |

> **In plain English:** Aim for parts that keep to themselves (low coupling) and that each do one clear job (high cohesion). Every pattern in this track is, one way or another, a tool for those two goals.

#### Worked example: one small change, counted

In month 5, organisers ask for **accessible seats**: some seats are flagged, and only fans who tick "I need step-free access" may book them. Here's where that change lands in two versions of MelaPass (file counts illustrative):

| | Tangled version | Ganesh's layered version |
|---|---|---|
| Where "may this fan book this seat?" lives | The seat-map page, the checkout endpoint, a stored procedure and the mobile API, each with its own copy | `BookingService`, once |
| Files changed | 9, across four folders | 4: one column, one rule, two endpoints that pass the tick box through |
| Places a future bug can hide | 4 copies that can drift apart | 1 |
| Can the rule be unit-tested without a database? | No | Yes |

The feature is the same. The difference is cohesion (the rule lives in one place) and coupling (the endpoints only pass a flag through; they don't know the rule).

> **Boundary check:** low coupling isn't zero coupling. Every part must depend on something, and wrapping every class in an interface "just in case" adds indirection that costs reading time and buys nothing. Decouple along lines that actually change separately: rules versus storage, MelaPass versus the card payment partner.

**Edge cases and exceptions:**

- **Duplication isn't always coupling's enemy.** The fan's six-ticket limit and an organiser's "max 200 complimentary tickets" look alike, but they change for different reasons and at different times. Merging them into one shared method couples two things that only look the same.
- **A shared model couples layers quietly.** If the `Order` entity EF Core saves is also the JSON shape the mobile app receives, renaming a column changes Rupali's API. Give each edge its own small shape.

> **Mini-challenge:** Milind's organiser sales page reads `db.Orders` directly from a Razor page, "just for this one screen". In month 6, Ganesh splits the `Total` column into `Subtotal` and `BookingFee`. What happens to the sales page, and when does anyone find out?

<details><summary>Answer</summary>

If the page uses the EF Core entity, the build breaks and Ganesh must fix a page he didn't know existed. If it uses a raw SQL string, it compiles happily and fails at run time with an "invalid column" error, on an organiser's screen, probably on payout day. Either way, a storage change broke a screen that had nothing to do with it: that's high coupling. Route the page through the business layer (or a query service) so storage changes stop at the data layer.

</details>

### What makes a layered monolith "good"

A layered monolith is not "a pile of code in one project". A good one has a few simple rules:

1. **Calls only go inwards** (or "down"): presentation → business → data. Never the other way round.
2. **Each layer only knows about the layer next to it.** The presentation layer doesn't write SQL. The data layer doesn't return HTTP status codes.
3. **Business rules live in one place.** If "max six tickets per fan" appears in three controllers and a stored procedure, you don't have layers, you have a mess with folders.
4. **One database, used through one data layer.** No sneaky queries from a Razor page straight into SQL.

> **Watch out!** "Monolith" describes **how you deploy**, not **how well you design**. A monolith can be beautifully organised or a tangled "big ball of mud". Most pain that people blame on monoliths is really pain from poor internal boundaries.

> **Boundary check:** layers organise **code**; they give no protection at **run time**. A leak in the data layer and a leak in the business layer crash the same process. Layers make change cheaper and testing easier, and that's all they promise.

**Edge cases and exceptions:**

- **The pass-through layer.** For simple reads ("list my orders"), the business layer often just forwards the call. That's fine. Don't invent rules to justify the layer, and don't skip it either, or the one read that later gains a rule has to be rewired.
- **Cross-cutting concerns don't fit one layer.** Logging, sign-in checks and timing run everywhere. Put them in middleware or decorators around the layers, not copied into each method.
- **Who owns the transaction?** If `PlaceOrderAsync` calls two repositories that each call `SaveChangesAsync`, you get two transactions, and a crash between them saves half an order. Let the business layer decide the unit of work and save once.

## How It Works (The Flow)

Let's follow one real request through Ganesh's month-2 design. A fan called "Fan 1042" (we keep fans anonymous) wants two tickets for the Holi Colour Run.

### The request, step by step

1. **The fan taps "Buy 2 tickets".** The browser sends `POST /orders` with the event ID and two seat IDs over HTTPS. App Service's built-in load balancer picks one of the running instances of `app-melapass-web-prod-uks`.
2. **The presentation layer receives it.** A minimal API endpoint checks the shape of the request (are the IDs numbers? is the fan signed in?) and calls `BookingService.PlaceOrderAsync(...)`. It does no business thinking.
3. **The business layer applies the rules.** `BookingService` checks the ticket limit (six per fan per event), asks the data layer whether the seats are still free, works out the price in £, and builds an `Order` object.
4. **The data layer saves it.** The order repository uses EF Core to write the order and mark the seats as sold in **one database transaction** in Azure SQL. A transaction means "all of it happens, or none of it does", like a bank transfer that can't take money out without putting it in somewhere.
5. **Back in the business layer, the ticket PDF is made.** In the month-2 design this happens **inside the same request**: the code draws a PDF with a QR code, saves it to Blob Storage in `stmelapassproduks`, and sends the email.
6. **The answer travels back out.** The business layer returns a result, and the presentation layer turns it into `201 Created` with the order number. The fan's screen says "You're going!"

> **Boundary check:** the "one transaction" in step 4 covers Azure SQL and nothing else. The PDF in Blob Storage and the email in step 5 happen **after** the commit and outside it. The database can promise "order and seats together, or neither"; it can't promise "order, PDF and email together".

**Edge cases and exceptions:**

- **Step 5 throws after step 4 committed.** The order is saved, but the fan gets a `500` and assumes nothing happened. Catch failures after the commit, return `201` anyway, and let a retry job finish the PDF and email.
- **The fan presses "Buy" again.** Their second request finds their own seats "taken" and gets a `409`, which looks like a sell-out. Send a request ID with each tap and return the first order when the same ID arrives twice.
- **An empty basket.** `seatIds` with zero items passes a "six or fewer" check. Validate the shape (one to six seats) at the edge, in the presentation layer.

> **Mini-challenge:** on a quiet Tuesday in month 3, the email provider starts taking 30 seconds to accept each message. Walk through steps 1 to 6 for Fan 1042. What does the fan see, what's in `sqldb-melapass`, and what happens if they refresh and try again?

<details><summary>Answer</summary>

Steps 1 to 4 finish in milliseconds and the order **commits**. Step 5 then waits 30 seconds on the email call while the fan stares at a spinner. Most people don't wait 30 seconds: they assume it's broken and refresh, even though the order and seats are already saved. When they try again, the seats are now theirs and so "taken": they get "Seat taken" for their own seats, and support gets a confused email. The fix is the one MelaPass eventually makes: move slow, non-essential work out of the request.

</details>

### The picture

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

Read it from the top. The request (1) enters the single process and lands in the presentation layer. The endpoint passes it inwards (2) to the business layer, which decides what should happen and asks the data layer (3) to save the order. The data layer is the only part that talks to Azure SQL (4). The business layer also writes the ticket PDF to Blob Storage (5). Finally (6), the answer flows back up through the same layers to the fan. Notice that the arrows only point **inwards and down**: the data layer never calls the business layer.

### The same flow in code

Here is the shape of that flow in C# on .NET 10. It is trimmed to show the layers, not every detail.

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

Each block has one job. If Milind changes the ticket limit from six to eight, only the business layer changes. If Rupali needs a different response shape for the mobile app, only the presentation layer changes. If the team later moves seat data to another database, only the data layer changes.

> **Watch out!** "Check the seats are free, then save" has a gap: two fans can both see a seat as free in the same millisecond. Real booking code closes that gap with a unique constraint or a row lock in the database, so the second save fails cleanly. [Chapter 8](#arch-data-workflow-patterns) and [Databases Ch 4 · Concurrency, locking and deadlocks](#db-concurrency) go deeper.

### Where the layers live in the solution

Ganesh's layout is boring on purpose:

| Project | Layer | May reference |
|---|---|---|
| `MelaPass.Web` | Presentation | `MelaPass.Domain` |
| `MelaPass.Domain` | Business | Nothing that knows about HTTP or SQL (just interfaces like `IOrderRepository`) |
| `MelaPass.Data` | Data | `MelaPass.Domain` (to implement its interfaces) and EF Core |

The `Web` project wires everything together at start-up with dependency injection, so the business layer gets a real `OrderRepository` at run time but only ever sees the `IOrderRepository` interface.

There's a catch hiding in that sentence. To register `OrderRepository`, `Web` must reference `Data`, and once it does, nothing stops an endpoint from asking for `MelaPassDb` directly and skipping the business layer. Project references enforce "Domain never sees SQL", but they can't enforce "Web never sees SQL". Two common fixes: move the wiring into a small start-up project that is the only one to reference everything, or add an **architecture test** to the build that fails if any type in `MelaPass.Web` other than the start-up code uses a type from `MelaPass.Data`.

> **Mini-challenge:** the per-fan limit in `PlaceOrderAsync` counts the fan's existing tickets, then saves. A fan with four tickets opens two browser tabs and buys two seats in each, at the same moment. What can happen, and which layer must close the gap?

<details><summary>Answer</summary>

Both requests count four, both see "4 + 2 = 6, fine", and both save: the fan ends up with eight. It's the same check-then-act race as the seat check. The business layer states the rule, but only the database can enforce it under concurrency: a lock on the fan's row for that event, or a serialisable check inside the same transaction as the save. The business layer still owns the rule; it just needs the data layer's help to make it hold.

</details>

> **Interview tip:** If an interviewer asks "what's the weakness of classic layering?", a strong answer is: "In the textbook version the business layer depends on the data layer, so database details leak upwards. Hexagonal and clean architecture flip that dependency so the rules sit in the middle." Then link it to a real example. [Design Patterns Ch 1](#dp-layered-hexagonal-clean) tells that story in depth.

### What goes wrong (two failure cases)

**Failure 1: the database is slow.** Suppose a heavy sales report runs against `sqldb-melapass` during a ticket drop. Step 4 now waits. Each waiting request holds a thread and a database connection. Because **every** feature shares the same process and the same connection pool, the home page, the event page and sign-in all slow down too, even though they have nothing to do with the report. One busy feature becomes everyone's problem.

**Failure 2: one feature crashes the process.** Step 5 runs inside the same process as checkout. If the PDF code leaks memory or throws an unhandled error on a background thread, the **whole app** restarts, and every fan mid-checkout gets an error. In the curry house, a fire in the tandoor closes the bar as well. This is called **shared fate**: parts that share a process share each other's bad days. Hold on to this one. It is exactly what happened in month 9.

**The everyday analogy:** a block of flats with one shared water tank. When one flat leaves a tap running, every flat's pressure drops, and when the tank runs dry, everybody's shower stops, including the people who were careful.

#### Failure 1 in numbers: the connection pool runs dry

Each App Service instance keeps a **pool** of open database connections, and SqlClient's default maximum is 100 per connection string. Little's Law tells you how many are in use: requests per second times how long each one holds a connection. Illustrative numbers for one instance during a drop:

| | Requests a second | Time holding a connection | Connections needed | Pool of 100 |
|---|---|---|---|---|
| Normal drop | 400 | 20 ms | 8 | Plenty spare |
| Report running, every query slower | 400 | 300 ms | 120 | Exhausted: 20 requests queue for a connection |

The report didn't use 100 connections. It slowed every **other** query enough that ordinary requests held their connections longer, and the shared pool did the rest. Requests waiting for a connection give up after the connection timeout (15 seconds by default) with an error that looks nothing like "a report is running".

> **Boundary check:** shared fate is the price of sharing, and sharing is also the monolith's superpower. You can soften it inside one process (separate pools, timeouts, limits on background work), but you can't remove it. Only a process boundary does that, and that's the trade Chapter 2 makes.

**Edge cases and exceptions:**

- **Not every exception kills the process.** An exception inside a request becomes a `500` for that one fan. An unhandled exception on a background thread you started yourself can end the whole process. Wrap background work in its own try-and-log.
- **Thread starvation looks like a slow database.** Code that blocks on async calls (`.Result`, `.Wait()`) ties up threads while it waits. Under load the thread pool runs short and every request queues, even ones that never touch SQL.
- **The restart loop.** When a crashed instance comes back, it's cold, and the waiting crowd arrives at once. It can fall over again before it's warm, which is exactly the 10:02 loop in month 9.

> **Try this yourself:** Open any web app you've written. Pick one endpoint and write down which layer each line belongs to. If a single method mixes HTTP status codes, business rules and SQL, you've found the first thing to tidy.

## The Microsoft / Azure Stack

### Mapping each part to Azure

Here is every component from the flow, with the Azure service MelaPass picked, why, and what else would have worked.

| Component in the flow | Azure service (MelaPass name) | Why this one | Alternative |
|---|---|---|---|
| The whole app (all three layers) | **Azure App Service**, Linux, `app-melapass-web-prod-uks` in `rg-melapass-prod-uks` | Fully managed web hosting. Push code, get HTTPS, scaling, deployment slots and health checks without touching a server. Perfect for one ASP.NET Core app. | Azure Container Apps if you already ship containers; a virtual machine only if you need full OS control. |
| The database | **Azure SQL Database**, server `sql-melapass-prod-uks`, database `sqldb-melapass` | Relational data (fans, events, seats, orders) with real transactions. Managed backups, patching and high availability. EF Core 10 supports it well. | Azure Database for PostgreSQL flexible server, if the team knows Postgres better. |
| Ticket PDFs and event images | **Azure Blob Storage** in storage account `stmelapassproduks` | Cheap, durable storage for files. Keeps big files out of the database. | Store PDFs in SQL (don't: it bloats the database and backups). |
| Secrets (card partner API key, email key) | **Azure Key Vault** `kv-melapass-prod-uks` | Secrets stay out of code and config files. The app reads them with its **managed identity**, so there is no password to leak. | App Service app settings with Key Vault references (which still point at Key Vault). |
| Logs, traces and alerts | **Application Insights** `appi-melapass-prod-uks`, backed by **Log Analytics** `log-melapass-prod-uks` | One place to see requests, failures, slow SQL calls and memory. Rajendra's alerts start here. | Any OpenTelemetry-compatible backend. |
| Sign-in for the app to Azure SQL | **Managed identity** with **Microsoft Entra** authentication | No SQL passwords in connection strings. | SQL logins (avoid in new designs). |
| Edge and caching for static files (added later) | **Azure Front Door** `afd-melapass` | Global entry point, TLS, WAF and caching for images and scripts. Not needed on day one. | App Service's own front end on day one, which is what MelaPass used. |

A few words on the choices Sudhir cares about most:

- **App Service, not a VM.** With a VM you patch the OS, configure IIS or a reverse proxy, and set up TLS yourself. App Service does all of that. For a team of four, that's weeks saved.
- **Two instances, not one.** Even at launch, the App Service plan runs at least two instances. If one instance restarts during a deployment or an Azure update, the other keeps serving fans. App Service balances traffic between them automatically.
- **Deployment slots.** The team deploys to a `staging` slot, warms it up, then **swaps** it into production. The swap is near-instant, and swapping back is the rollback plan.
- **Stateless web tier.** No session data in the web server's memory. Sign-in uses cookies and tokens, so any instance can serve any request. That makes scaling out a slider, not a project.

> **Boundary check:** two instances protect you from **one instance** failing, not from bad code (both run the same build) and not from a regional outage (both sit in UK South). A slot swap swaps the **app**, never the **database**: production and staging share `sqldb-melapass`, so any schema change is live for both the moment it runs.

**Edge cases and exceptions:**

- **Settings that must not swap.** Some settings belong to the slot, not the code, such as a flag that points staging at a test payment account. Mark them as slot settings ("sticky"), or they travel into production with the swap.
- **The warm-up that isn't.** A swap warms the staging slot by calling it before switching traffic. If the warm-up path doesn't touch the database or load the heavy code, the first real fans still pay the start-up cost. Point the warm-up at a page that does real work.

> **Mini-challenge:** a release renames `Seats.Status` to `Seats.State`. The pipeline deploys to `staging`, runs the EF Core migration, warms up, and swaps. The swap goes perfectly. Why did production throw errors for the four minutes before the swap?

<details><summary>Answer</summary>

The migration ran against the **shared** database while production was still running the old code, which queries `Status`. For those four minutes, every seat query in production failed. Slots make code changes reversible, not schema changes. Use expand and contract instead: add `State`, write both, switch reads, and drop `Status` in a later release ([Databases · Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases)).

</details>

> **Aha!** Notice what's **not** on the list: no message broker, no API gateway, no Kubernetes, no service mesh. Every one of those solves a real problem, but MelaPass doesn't have those problems yet. The best architecture for month 0 is the one with the fewest moving parts that still meets the need.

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

Everything MelaPass runs lives in one resource group in UK South. Fans and venue scanners both talk to the same App Service app. The app is the only thing that touches the database, the storage account and Key Vault, and it uses its managed identity for all three. Application Insights collects telemetry and stores it in the Log Analytics workspace.

### Build it: the baseline with the Azure CLI

This is the shape of Ganesh's first-day script. It creates the App Service plan and web app, turns on a managed identity, and creates an Azure SQL server that only accepts Microsoft Entra sign-in. **Shape only — check the current docs** for exact flags and runtime names.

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

After this, two small steps remain, both done once: create a contained database user in `sqldb-melapass` for the app's managed identity, and point the app's connection string at the server with `Authentication=Active Directory Default`. The App Service plan name `asp-melapass-prod-uks` and the two-vCore General Purpose database size are examples; pick sizes from load tests, not guesses. Microsoft Learn marks the vCore purchasing model as the recommended one for new databases.

> **Boundary check:** with `--enable-ad-only-auth`, the app can't reach the database at all until that contained user exists, so a first deploy that "can't log in" usually means step two above was skipped, not that managed identity is broken. And this script builds one region with no zone redundancy; it's a sensible month-0 baseline, not a disaster-recovery plan.

> **Try this yourself:** Run steps 1 to 4 in your own subscription with your own names, deploy the default `dotnet new webapi` template, and open the app's URL. Then delete the resource group so you don't pay for idle capacity.

> 🔗 **Deep dive:** Production settings for each service are in the Azure Services Field Guide: [Azure App Service](#azs-compute/h-azure-app-service) and [Azure SQL Database](#azs-databases/h-azure-sql-database). For a full Bicep template of a monolith, see [Services Ch 1 · Infrastructure as code from day one](#services-monolith/h-infrastructure-as-code-from-day-one).

## Real-World Use Case

### The six-week MVP that sold the Holi Colour Run

**The problem.** In month 0, MelaPass had no product, no customers and a hard deadline: three festival organisers wanted to start selling in six weeks. Ujwala needed something that worked, cost little, and could change every day as organisers asked for new things.

**The choice.** Sudhir and Ganesh agreed on a layered monolith on App Service and Azure SQL, with three rules written on the whiteboard:

1. Layers: `Web` calls `Domain`, `Domain` calls `Data` through interfaces, never the other way.
2. No business rule outside `Domain`. If Pournima finds herself writing `if (tickets > 6)` in an endpoint, she moves it.
3. Everything in infrastructure as code from day one, so a broken environment can be rebuilt in minutes.

Pournima asked the obvious question during the second week.

> **Pournima:** "If one big app is so good, why does anyone split things up?"
>
> **Sudhir:** "Because 'good' depends on your size and your traffic. A family car is perfect for a family. It's a terrible bus. Right now we're a family. We'll know we've become a bus when the car starts to struggle, and we'll have the data to prove it."

**The outcome.** Some illustrative numbers from the first months:

| Measure | Month 2 (launch) | Month 6 |
|---|---|---|
| Developers | 4 | 8 |
| Deploys per week | 10 to 15 (small, frequent) | 4 to 6 |
| Peak load | About 1,800 tickets in the first hour of the Holi Colour Run | About 6,000 tickets in the first hour of a summer drop |
| App Service instances | 2 | 2 normally, 4 during drops |
| Time to add a feature like "gift a ticket" | 2 days | 4 days |
| Outages caused by architecture | 0 | 0 |

The monolith did its job. One codebase meant Ganesh could rename a class and the compiler found every use. One database meant buying a ticket, marking a seat as sold and recording the payment happened in **one transaction**, with no chance of a sold seat with no order. One deployment meant one pipeline, one log stream and one thing to roll back. Rajendra had one dashboard to watch.

Notice the second column, though. Deploys per week **dropped** as the team grew, and features took longer. Those were the first faint warning lights. We'll come back to them in "Month 9: when one app starts to hurt" below.

> **Mini-challenge:** between month 2 and month 6 the team **doubled**, yet deploys per week fell by more than half. Nothing crashed. Name three forces inside one codebase that could explain it, and say which number you'd watch to catch the trend early.

<details><summary>Answer</summary>

Any three of: more merge conflicts in shared files such as `BookingService.cs`; a longer build and test run, so changes are batched; more people needing to agree before a release, because every deploy ships everyone's work; a habit of freezing deploys before drops; and fear, because one bad change can take down checkout. Watch **lead time** (commit to production) and deploys per developer per week. Both drift quietly long before an outage makes the problem obvious.

</details>

### The same pattern elsewhere

Most small online shops, booking sites and internal business apps start exactly like this: one web app, one relational database, a storage bucket for files. Many of them never need to change, because their team and traffic stay small enough for one well-organised app to handle comfortably for years.

## Trade-offs (Pros & Cons)

| Area | Pros | Cons |
|---|---|---|
| **Cost** | Cheapest to run: one App Service plan, one database. Cheap at low volume. | You scale **everything** together. A busy checkout means paying for more copies of the reports code too. |
| **Complexity** | Lowest. One codebase, one build, one deployment, one database schema. A new developer can run it locally in minutes. | Complexity grows **inside** the codebase. Without discipline, layers blur and it becomes a "big ball of mud". |
| **Latency** | Calls between parts are in-process method calls, measured in nanoseconds. No network hops to fail. | One slow part (a heavy query, a big PDF) can slow every request because they share threads, memory and connections. |
| **Data consistency** | Real ACID transactions across the whole business. Easy to keep data correct. | One database becomes a single, shared bottleneck and a single point of failure. |
| **Team skills** | Any web developer can work on it. No distributed-systems knowledge needed. | Past about 8 to 10 developers in one codebase, people trip over each other: merge conflicts, slow builds, "who owns this?" |
| **Operations** | One thing to monitor, one log stream, one stack trace. Debugging is a breakpoint. | Shared fate: one crash or leak takes down everything. Every change, even one line, needs a full redeploy. |
| **Scaling** | Scale out is easy if the app is stateless: add App Service instances. | You can't scale one hot feature on its own. Memory or CPU hogs force you to scale the whole app. |

**Use it when:**

- You are starting a new product and don't know your boundaries yet.
- The team is small (roughly one to eight developers) and works closely together.
- Strong consistency matters and most data changes touch several tables at once.
- Traffic is modest or predictable, or the whole app scales evenly with load.
- You want the lowest cost and the fewest moving parts to operate.

**Avoid it when (or start planning to move on when):**

- Several teams need to ship independently and keep blocking each other.
- One feature has very different scaling needs from the rest (for example, PDF generation spikes during a drop while everything else is quiet).
- A failure in a minor feature keeps taking down a critical one, and isolation inside the process isn't enough.
- Deploys have become rare, slow and scary, so the business waits for engineering.
- Different parts genuinely need different technology, such as a document database for one feature and relational data for another.

**Rule of thumb:** Start with a well-layered monolith, make it modular, and split it only when you can name the specific pain a split will fix.

> 🔗 **Deep dive:** For how far a monolith can scale before you split, see [Services Ch 1 · Scaling a monolith: how far can it go?](#services-monolith/h-scaling-a-monolith-how-far-can-it-go). For a scored checklist, see [Services Ch 1 · The tipping-point scorecard](#services-monolith/h-the-tipping-point-scorecard).

## From monolith to layers to modular monolith

"Monolith", "layered", "N-tier" and "modular monolith" get mixed up all the time. They answer two different questions:

- **How is the code organised inside?** (single blob, horizontal layers, or vertical modules)
- **How many separate places does it run?** (tiers)

### Logical layers vs physical tiers

A **layer** is a box in your code. A **tier** is a box in your infrastructure. You can put several layers in one tier, and that's normal.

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

On the left are MelaPass's three **logical** layers. On the right are its two **physical** tiers. All three layers run together in tier 1, the App Service app, and the database is tier 2. So MelaPass is "three layers, two tiers".

> **Pournima:** "Wouldn't it be more 'proper' to put the business layer on its own server? Three layers, three tiers?"
>
> **Sudhir:** "That's what classic N-tier did in the 2000s: web servers, application servers, database servers. Sometimes there was a good reason, like a firewall between the web servers and the business logic. But each extra tier adds a network hop, which adds latency, a new way to fail, and another thing to deploy and secure. Split tiers when you have a reason, such as security zones or very different scaling needs, not because the diagram looks neater."

> **In plain English:** Layers are about keeping code tidy. Tiers are about where it runs. More tiers means more network hops, so add them only for a real reason.

**The everyday analogy:** moving the curry house's kitchen into a separate building across the road. The menu and the recipes don't change at all, but every order now needs a runner to cross the traffic, and on a rainy Friday the runners become the bottleneck.

#### Worked example: what a third tier would have cost at checkout

Suppose Ganesh had put `BookingService` on its own App Service app. One `PlaceOrderAsync` makes several calls across the old layer line: check the fan's limit, check the seats, price the order, save it (illustrative):

| | Three layers, two tiers (what MelaPass built) | Three layers, three tiers |
|---|---|---|
| Calls from the web code into business code per order | 1 method call | 1 HTTP call |
| Cost of that call | Well under a microsecond | About 1 to 2 ms inside one region, plus serialisation |
| If business code calls back to web code for anything | Free | A second hop, and a design smell |
| New things to deploy, secure and monitor | None | A second app, its identity, its network rules |
| New ways to fail | None | Timeouts, DNS, TLS, version mismatch between tiers |

One extra millisecond is nothing on its own. The real cost is **chattiness**: an interface designed for in-process calls ("get the seat, now get the price, now get the fan") makes dozens of calls per request, and each becomes a network hop the moment you split tiers.

> **Boundary check:** a separate tier is worth it for a security zone (code that must sit behind an extra firewall), for very different scaling (a CPU-heavy part that would otherwise force the whole app to scale up), or for a different runtime. Tidiness alone never is: that's what layers are for.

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

Read the three pictures left to right. A **single-tier monolith** mixes everything: a page that builds HTML, applies a discount and runs SQL in the same method. A **layered** app slices the same code horizontally by technical job. A **modular monolith** first slices the app vertically by **business area** (here: Catalogue, Booking, Payments), and then, inside each module, keeps the familiar layers (UI, business logic, data access). It is still **one deployment**, but with walls between the modules.

### Side by side

| | Single-tier monolith | Layered (N-tier) monolith | Modular monolith |
|---|---|---|---|
| **Code is split by** | Nothing, or by page | Technical job: presentation, business, data | Business area first (Catalogue, Booking, Payments), then layers inside each |
| **Deployed as** | One unit | One unit (layers may sit on separate tiers) | One unit |
| **Database** | One, used from anywhere | One, used only through the data layer | One server, but each module owns its own tables or schema |
| **Where a change lands** | Anywhere. Hard to predict. | Often in all three layers at once ("add a field" touches every layer) | Mostly inside one module |
| **Team fit** | One or two people | A small team, roughly up to 8 | Several small teams, each owning a module |
| **Failure isolation** | None | None at run time | None at run time, but much cleaner seams to split later |
| **Typical Azure shape** | One App Service app with inline SQL | One App Service app plus Azure SQL | One App Service or container app plus Azure SQL with a schema per module |
| **Path forward** | Refactor into layers | Regroup layers into modules | Extract modules into services, one at a time |

> **Aha!** Layered and modular are not rivals. A modular monolith is usually **layers inside modules**. The big shift is that the first cut is by **business** ("booking"), not by **technology** ("data access"). Business areas change together; technical layers usually don't.

### Why the modular monolith is the stepping stone

Sudhir calls the modular monolith "microservices with the training wheels on". You get most of the design benefits of services (clear ownership, small areas of change, explicit contracts between modules) without paying for networks, distributed transactions or many deployments. And if you ever do need to split, each module is already a service-shaped piece with a clear edge.

The rules that make it work are simple to say and hard to keep:

1. A module only talks to another module through a **public interface** (for example `IPaymentsModule`), never by reaching into its classes.
2. A module never reads another module's **tables**. If Booking needs a payment status, it asks Payments.
3. Architecture tests in the build fail if someone breaks rules 1 or 2.

**The everyday analogy:** a row of terraced houses. Each house has its own front door, its own kitchen and its own post box, but they share one roof and one foundation. Neighbours knock on the door rather than climbing through the window. And if one day you want to move a house to a different street, its walls and doors are already where they need to be. Where the analogy breaks: a fire in one terraced house is stopped by a party wall. In a modular monolith there's no such wall at run time: every module still shares one process.

#### Worked example: Payments becomes a module

In month 9, before anything leaves the app, Ganesh draws the first module wall around Payments:

1. All payment classes move into `MelaPass.Payments`. Only one type is public: `IPaymentsModule`, with `ChargeAsync(orderId, amount)` and `RefundAsync(orderId)`.
2. The `Payments` table moves into its own SQL schema, `payments`, and only the Payments module's `DbContext` maps it.
3. An architecture test fails the build if any other project uses a type from `MelaPass.Payments` other than `IPaymentsModule`.
4. The first build after the move fails in 11 places (illustrative): Booking code that read `Payments.Status` directly. Each is rewritten to ask `IPaymentsModule`.

Those 11 failures are the gift. Each one is a hidden coupling that would have become a broken network call during an extraction. Fixing them inside one process costs minutes each.

> **Boundary check:** a modular monolith improves **design** isolation, not **run-time** isolation. Every module still shares one process, one memory, one thread pool and one deploy. It shortens the road to services; it doesn't make the trip for you.

**Edge cases and exceptions:**

- **One transaction across two modules.** It's tempting, because it works: Booking and Payments can commit together in one `SaveChanges`. Each such transaction is a place where a later extraction has to become a saga. Allow it knowingly, and list each one.
- **EF Core navigation properties leak across walls.** `Order.Payment.Status` quietly joins across modules. Keep only IDs across module boundaries, never object references.
- **The "shared" module that grows.** A `Common` project that every module references becomes the new big ball of mud. Keep it to genuinely technical helpers, never business rules.

> **Mini-challenge:** suppose Ganesh had built a perfect modular monolith from month 0, with a separate Fulfilment module for PDFs. Would the month-9 outage have happened?

<details><summary>Answer</summary>

Yes, exactly the same way. The static PDF cache would still live in the one shared process, fill the one shared memory and restart checkout with it. Modules separate **code**, not **memory**. What the modular monolith would have changed is the **next** step: extracting Fulfilment into `tickets-worker` would have taken days instead of weeks, because the wall and its contract were already there.

</details>

> 🔗 **Deep dive:** [Design Patterns Ch 2 · Modular monolith](#dp-modular-monolith-ddd/h-pattern-modular-monolith) covers module contracts and architecture tests in depth, and [Services Ch 2 · The middle path: the modular monolith](#services-breaking-monolith/h-the-middle-path-the-modular-monolith) shows one being built step by step.

## Month 9: when one app starts to hurt

**Month 9. Wednesday. 10:00. The Diwali on the Common drop.**

It's the biggest festival MelaPass has ever sold. About 40,000 fans arrive in the first minute. Here is the morning again, this time through Rajendra's dashboards in Application Insights.

**10:00.** Tickets go on sale. The event page is slow but alive. Orders start to flow.

**10:01.** Memory on every App Service instance climbs in a straight line. The .NET garbage collector runs almost non-stop, trying to free memory that can't be freed. Response times jump from 300 milliseconds to several seconds.

**10:02.** Memory is full. The app restarts. Because the ticket-PDF code runs in the same process as everything else, **checkout restarts with it**. Fans halfway through paying see an error page. Their browsers retry, and the retries land on an app that is still starting up.

**10:02 onwards.** The app comes back, fills up again and restarts again, in a slow, painful loop, until Ganesh finds the cause and ships a hotfix later that morning. The festival still sells out, but slowly, and with a lot of angry posts from fans who were thrown out of checkout.

### What actually went wrong

In month 7, a developer on the fulfilment side added a "reprint my ticket" feature. To make reprints instant, they kept every generated ticket PDF in a **static in-memory dictionary**. It seemed harmless, and on a normal day it was: the weekly deploy restarted the app before the cache grew large. On drop day, thousands of orders a minute filled that dictionary with PDFs of about 1.5 MB each, and nothing ever removed them.

The developer did nothing unusual. The **system** allowed a nice-to-have feature to share memory with the most important feature in the company. That's shared fate.

**Edge cases and exceptions:** caches that grow without limit are the classic leak, but they have cousins worth knowing.

- **A cache with no size limit or expiry.** Any `static` dictionary keyed by something users create (orders, sessions, search terms) grows with traffic. Use a cache with a size limit and expiry, such as `IMemoryCache` with `SizeLimit` set, or a shared cache outside the process.
- **Event handlers that are never removed.** An object that subscribes to a long-lived event stays alive as long as the event's owner does. It looks like a cache leak in a memory dump and is found the same way.
- **Large objects.** In .NET, objects of roughly 85 KB or more go on the large object heap, which is collected less often. A 1.5 MB PDF is always one of them, so thousands of them make memory climb faster than the same total in small objects would.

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

The sequence shows the chain. Every purchase also created a PDF. Every PDF stayed in shared memory. Memory filled on every instance at the same time, because every instance ran the same code with the same leak. When the app restarted, checkout went with it, and the retries from frustrated fans piled onto an app that was still warming up.

### "Why not just add a bigger server?"

Pournima asked it during the drop, and she asks it again at the review on Thursday morning. It's the question everybody asks first, and it's a fair one.

Giving one machine more CPU and memory is called **scaling up** (or vertical scaling): a bigger server instead of more servers. On App Service, it means moving the plan to a larger size. Scaling up is often the right first move, because it needs no code changes. It helps when the app is simply short of CPU or memory for honest work.

> **Sudhir:** "A bigger server only fills up more slowly. The crash comes later; it still comes. More copies of the app each have the same leak. We'd be buying a bigger bucket for a tap we can't turn off. Fix the leak first, then ask the real question: why could a reprint feature take down checkout at all?"

| Move | What it means | Helps when | Doesn't help when |
|---|---|---|---|
| **Scale up** | A bigger App Service plan size: more CPU and memory per instance | The app is honestly short of CPU or memory | Memory leaks, slow database queries, locking; and there's always a biggest size |
| **More instances** | More copies of the same app (Chapter 2 calls this **scale out**) | The web tier is busy and the app is stateless | Every copy shares the same bug, and the same database |

Here is Sudhir's "bigger bucket" in numbers. Say the leak adds about 1 GB a minute to each instance during the drop, and each instance has about 2 GB to spare when the sale opens (illustrative, but it matches the two-minute crash):

| Option | Spare memory per instance | Time to crash | What it buys |
|---|---|---|---|
| As it was | 2 GB | about 2 minutes | Nothing |
| Scale up one size, roughly double the memory | about 4 GB or more | about 4 minutes | Two extra minutes of selling, then the same crash |
| Twice as many instances | 2 GB each, half the orders each | about 4 minutes | The same two minutes, and twice the bill |
| Remove the static cache | 2 GB, flat | No crash | The fix |

Both scaling moves push the crash back; neither stops it, because the leak grows with orders, and a drop is nothing **but** orders. Scaling is for honest load. A leak isn't load.

> **Boundary check:** scaling up is still often the right **first** move: it's fast, needs no code change and buys time when the load is real. It stops working when the problem is a leak, a lock, a slow query or shared fate, and it has a ceiling: there's always a biggest plan size, and every step up raises the bill for every hour, not just the busy ten minutes.

The hotfix removed the static cache. But the post-incident review found a pattern of problems that no single fix could solve:

| Symptom in month 9 | Root cause |
|---|---|
| A PDF memory leak took down checkout | Shared fate: one process, one memory space for every feature |
| The nightly payouts job at 02:00 slowed the whole site and paged Rajendra at 3 a.m. | Background jobs ran inside the web app and competed with fans for CPU and database time |
| A one-line fix to an email template waited five days | Every change needs a full build and full redeploy, and there's a deploy freeze 48 hours before every drop |
| Merge conflicts in `BookingService.cs` (now 2,400 lines) every day | 12 developers in one codebase, with blurry ownership |
| The full test suite took 25 minutes and the pipeline 45 | One build for everything, even when only one area changed |
| The event page and checkout couldn't be scaled separately | Everything scales together as one unit |

> **Rajendra:** "I don't mind getting paged. I mind getting paged for something that has nothing to do with the thing that broke."

> **Mini-challenge:** Ujwala asks whether any of the six symptoms can be fixed **this month**, without splitting into services. Pick the one you'd tackle first inside the monolith, and say how.

<details><summary>Answer</summary>

The 02:00 payouts job is the easiest win. Move it out of the web app into a separate process, such as an App Service WebJob on its own plan or a scheduled Azure Function, and point its heavy reads at a readable secondary or replica of the database instead of the primary. That removes one source of shared fate in days, with no change to checkout. It's also a small rehearsal for Chapter 2: the first time a piece of MelaPass runs somewhere else.

</details>

Sudhir's conclusion is calm.

> **Sudhir:** "The monolith didn't fail. It succeeded so well that we outgrew it. Ganesh's layers make the next step much easier than it would have been. First we draw module walls inside the app, so we can see the seams. Then we take the riskiest pieces out, starting with ticket PDFs, and run them on their own."

That's where [Chapter 2](#arch-microservices) begins.

> **War story:** Shared-fate outages like this are among the most common incident types in growing monoliths. The trigger is rarely the "important" code. It's usually a cache, a report, an image resizer or a scheduled job added later, which nobody thought of as risky because it wasn't on the critical path. Except it was, because it shared the process.

## Common mistakes

1. **Splitting into services on day one "to be ready for scale".** You pay the full cost of a distributed system before you know your boundaries. **Fix:** start with a layered monolith and split when you can name the pain.
2. **Business rules leaking into controllers or stored procedures.** "Max six tickets" ends up in three places, and they disagree. **Fix:** keep every rule in the business layer and make endpoints thin.
3. **Putting slow work inside the request.** PDF generation, emails and reports run while the fan waits, and share the request's memory and threads. **Fix:** hand slow work to a background worker or queue, even inside a monolith.
4. **Keeping state in the web server's memory.** Sessions or caches in process memory break scale-out and cause leaks. **Fix:** keep the web tier stateless; use a shared cache such as Azure Managed Redis if you need one, with expiry.
5. **Running only one App Service instance.** Every deploy and every platform update becomes an outage. **Fix:** run at least two instances and deploy through a staging slot.
6. **Confusing layers with tiers.** Teams split layers across servers "for architecture" and add latency and failure points for no gain. **Fix:** add a tier only for a clear reason, such as security zones.
7. **Letting the shared database become everyone's integration point.** Reports, jobs and other tools query any table directly. **Fix:** one data layer, and give reports a read replica or a separate store.
8. **Not watching memory and dependency time.** The month-9 leak was visible minutes before it hurt. **Fix:** alert on memory growth, response time and SQL dependency duration in Application Insights.

## Key takeaways

- A **monolith** is one app deployed as one unit. It's the right starting point for most new products.
- **Layers** organise code by job: presentation (HTTP), business (rules) and data (storage). Calls only go inwards.
- A **layer** is a code boundary; a **tier** is a runtime boundary. MelaPass was three layers in two tiers.
- Good designs have **low coupling** (parts don't break when their neighbours change) and **high cohesion** (each part does one clear job).
- **Scaling up** (a bigger server) is a fine first move for honest load, but it can't fix a leak, a lock or shared fate.
- On Azure, the baseline is **App Service** plus **Azure SQL Database**, with Blob Storage, Key Vault, managed identity and Application Insights around it.
- The monolith's superpower is **sharing**: one transaction, one deploy, one log stream, in-process calls.
- Its biggest risk is also sharing: **shared fate**, where one bad feature takes down everything.
- A **modular monolith** splits by business area first. It's the best stepping stone towards services.
- Split only when you can name the pain: team collisions, shared-fate outages, slow deploys or very different scaling needs.

## Check yourself

1. What is the difference between a layer and a tier? Give MelaPass's numbers.

<details><summary>Answer</summary>

A layer is a logical grouping of code (presentation, business, data). A tier is a physical place where code runs (App Service, Azure SQL). MelaPass had three layers running in two tiers: all three layers in App Service, plus the database tier.

</details>

2. In a layered app, which layer should hold the rule "a fan can buy at most six tickets per event", and why?

<details><summary>Answer</summary>

The business layer. Rules belong in one place so they can't disagree, can be unit-tested without HTTP or a database, and can change without touching endpoints or SQL.

</details>

3. Why didn't adding more App Service instances fix the month-9 outage?

<details><summary>Answer</summary>

Every instance ran the same code with the same memory leak, so each one filled up. More instances only delay the failure. The real problem was shared fate: the PDF feature shared memory with checkout.

</details>

4. What makes a modular monolith different from a layered monolith?

<details><summary>Answer</summary>

A modular monolith splits the code by business area first (Catalogue, Booking, Payments), with walls and public interfaces between modules, and keeps layers inside each module. It is still deployed as one unit, but the seams for a future split are already clear.

</details>

5. Name two signals that tell you a monolith is ready to be split.

<details><summary>Answer</summary>

Any two of: several teams blocking each other in one codebase; a minor feature repeatedly taking down a critical one; deploys becoming rare, slow or frozen; one feature needing very different scaling from the rest; parts that genuinely need different data stores.

</details>

## Where to go deeper

- [Design Patterns Ch 1 · Layered vs hexagonal vs clean](#dp-layered-hexagonal-clean): the strict version of layering, and how hexagonal and clean architecture fix its dependency problem.
- [Design Patterns Ch 2 · Modular monolith](#dp-modular-monolith-ddd/h-pattern-modular-monolith): module contracts, bounded contexts and architecture tests.
- [Services Ch 1 · The humble monolith](#services-monolith): a full monolith build on App Service and Azure SQL, with a different outage story.
- [Services Ch 2 · The middle path: the modular monolith](#services-breaking-monolith/h-the-middle-path-the-modular-monolith): turning a monolith into modules before extracting services.
- [System Design Ch 3 · What "stateless" really means](#sd-scaling/h-what-stateless-really-means): why stateless web tiers scale out easily.
- [Azure Services Field Guide · Azure App Service](#azs-compute/h-azure-app-service): production configuration for the app tier.
- [Chapter 2 · Microservices architecture](#arch-microservices): what MelaPass did next.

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
