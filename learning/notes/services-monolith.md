---
title: Chapter 1 · The humble monolith
track: Services
date: 2026-12-01
summary: Build SwiftBite's first version (MVP) as a clean ASP.NET Core monolith on App Service and Azure SQL. Learn why starting with a monolith is smart, fix its first big outage, and see the point where it becomes a big ball of mud.
---

What do you do on a Friday evening when nobody wants to cook? In Lakeview, about 40 people a minute open the same app and order. That app is a **monolith**: one application that you deploy as a single piece. After this page, you can build a good one on Azure and find out why it suddenly stands still. You can also measure when one app isn't enough any more.

## Learning objectives

After reading this page, you'll be able to:

- Explain why starting with a monolith is often wise
- Build a clean ASP.NET Core monolith on Azure
- Find why a busy system is slow while the CPU stays low
- Recognise when code is turning into a big ball of mud

## In short

SwiftBite starts as **one ASP.NET Core application** on **Azure App Service**, with **one Azure SQL database** and **Blob Storage** (Azure's file storage) for menu photos. This is not a weak choice. It is the smartest way to start.

In this chapter you will:

- build it well;
- get through its first big outage (a report query that freezes the whole site);
- learn how far a monolith can scale on Azure;
- get a **tipping-point scorecard**. It uses facts, not fashion, to tell you when the monolith has become a **big ball of mud**.

> **Related tracks:** [Azure Services Field Guide: Ch 1 · Choosing and configuring Azure compute](#azs-compute).

## Words you need

| Word | Simple meaning |
|---|---|
| Monolith | A system that is built and deployed (released) as one piece |
| Instance | One running copy of the application |
| Thread pool | The set of workers in a process that run requests |
| Connection pool | A set of open database connections that requests share |
| Transaction | A group of database steps that all succeed or all fail |
| Lock | A hold on data, so that other requests must wait |
| Isolation level | How strongly one transaction is protected from others |
| Read replica | A read-only copy of the database |
| Index | A sorted list that helps the database find rows fast |
| Coupling | How much one part depends on another part |
| Blast radius | How much of the system one failure breaks |
| Managed identity | An identity that Azure gives your app, so it needs no password |
| Bicep | Azure's language for describing resources as code |

## The crisis

Try to guess the cause before the clock says 7:41 p.m.

**Month 5. Friday. 7:31 p.m.**

SwiftBite has 50,000 users. Friday dinner is the busiest hour of the week: about 40 orders a minute, and growing. Meera is at her sister's birthday dinner.

Amit is on call (he must answer alerts). You are on the sofa, watching a film a little. Application Insights live metrics (Azure's live monitoring screen) is open on your laptop, from habit.

The order counter goes up every second or two: 2,301, 2,302, 2,303. In the film, someone is stopping a bomb. Later, you will remember which of the two caused more stress.

**7:31 p.m.** The live graph of "Server response time" jumps from a normal 180 milliseconds to 4 seconds. Then to 12 seconds.

**7:32 p.m.** More and more requests fail. The checkout endpoint `POST /orders` times out (gets no answer in time). The home page does too. So does the **login page**, which has nothing to do with orders.

**7:33 p.m.** The availability alert arrives on Amit's phone. He writes in the team channel:

> **Amit:** the site is very slow. everything. not only checkout. checking app service
> **Amit:** CPU on the app is only 35%?? memory fine??
> **Amit:** restarting the app

**7:36 p.m.** The restart brings the site back for 90 seconds. Then it freezes again.

**7:38 p.m.** You open **Query Performance Insight** for the Azure SQL database. Then you run a quick check for blocked sessions (database connections that are waiting):

```sql
SELECT r.session_id, r.blocking_session_id, r.wait_type, r.wait_time, t.text
FROM sys.dm_exec_requests AS r
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) AS t
WHERE r.blocking_session_id <> 0;
```

The result shows a long chain. **Ninety-four** sessions are waiting. All of them wait for locks, such as `LCK_M_RIn_NL` (new rows waiting on range locks). All the chains lead back to one session. That session is running a query that starts with:

```sql
SELECT r.Name, SUM(o.Total) AS Revenue, COUNT(*) AS Orders ...
FROM Orders o JOIN Restaurants r ...
```

It is the new **Restaurant Earnings Report**. The owner of Spice Route Kitchen asked for it on Monday. A developer added it to the Partner Portal pages on Wednesday. Tonight at 7:30 p.m., the owner opened it to see how Friday was going. It was slow, so he pressed refresh. Four times.

**7:41 p.m.** You end the session (`KILL 87;`). The site recovers in seconds. Orders come in again. The restaurant owner refreshes a fifth time. The site freezes again.

**7:43 p.m.** Amit removes the report's menu link from the code and hot-deploys (releases a quick fix to the live site). It takes 9 minutes. The build runs all the tests, and nobody remembers how to skip them.

**7:56 p.m.** The site is stable. The total effect: about **25 minutes where almost nothing worked**, at the busiest time of the week. About a thousand orders did not happen. A few hundred customers ordered from another company.

**Saturday, 10:00 a.m.** The team holds a post-incident review (a meeting about what went wrong). Meera drove straight in, so she is still wearing last night's party clothes. She asks the only important question:

> **Meera:** "How did a *report* take down *login*?"

That question is the subject of this chapter. To answer it, you need to know three things: what a monolith is, why it was still the right choice, and what went wrong.

## The concept in plain English

> [!IMPORTANT]
> A monolith describes how you deploy. It is not a reason to write tangled code.

### What a monolith really is

A **monolith** is a system that is **built, deployed and run as one unit**. It has one codebase, one build, one deployment and usually one database. Every feature runs inside the same process (one running program), from menus to restaurant reports. All features share the same memory, thread pool, connection pool and database.

**In plain English:** one program does everything. You build it once and release it once. All features live in the same place and use the same resources.

> **Aha!** Think of a monolith as a **food truck**. It has one vehicle, one kitchen and one team. It is cheap and fast to set up. Everyone can see everything. To change the menu, you just change it. But if the fryer catches fire, the whole truck stops serving. The drinks counter stops too, although it never used the fryer.

That is what happened on Friday. The "fryer" was one report query. The "drinks counter" was the login page.

In a food truck, everybody sees the smoke. The features of a monolith can't see each other. The login code did not know that the report existed. It only found no free database connection, and waited until it timed out.

**What every feature shared on Friday:**

| Shared thing | How many | When one feature hogs it |
|---|---|---|
| Thread pool | One per process | Blocked threads delay every request, including health checks |
| SqlClient connection pool | One per connection string per process; 100 by default | Requests wait in line for a free connection, then fail |
| Azure SQL database | One | All features share locks, CPU and IO (disk reads and writes) |
| Deployment | One | The report's fix is released together with everything else, and must wait for it |

> **Boundary check:** "one deployable unit" does not mean "one machine". SwiftBite runs two identical instances. More copies share the load. But a bad query or a bad deploy hits all of them at the same time. For example, on Friday it didn't matter which of the two answered Geeta. Both waited for the same table.

**Edge cases and exceptions:**

- **A monolith with a helper.** A WebJob (a background program on App Service) may be built from the same codebase. It may be released at the same time and use the same database. It is still part of the monolith. Count the things you deploy and the data they share, not the processes.
- **The distributed monolith.** These are services that must be released together, or share one database. You pay the network costs and they still fail together. See [The distributed monolith: the worst of both worlds](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds).

### Monolith is not a dirty word

Before we fix anything, one point must be clear: **choosing a monolith was right.** Martin Fowler gives well-known advice called "MonolithFirst". Almost every successful microservices story started as a monolith that became too big. Systems designed as microservices from the first day often had serious problems.

Sam Newman says almost the same in *Monolith to Microservices*. You should have a good reason to choose microservices. They are not the normal first choice.

Why? Because at launch you **do not know your boundaries yet** (where one part should end and another begin). You do not know if "delivery tracking" belongs with "orders" or with "riders".

You do not know which feature will be very busy. You learn this by running the business.

Moving a wall inside one codebase is a refactor (a change to code structure). Moving a wall between two services is a migration (a large, risky move).

**In plain English:** start with one app, because you do not know yet where the walls should be. Walls are expensive to move when a network is between the two sides.

**The everyday example:** a couple in their first flat does not order built-in wardrobes on the first day. First they live with simple furniture. They learn where the morning sun falls and which room nobody uses. *Then* they call the carpenter.

This is what the monolith gave SwiftBite in its first five months:

| Advantage | What it meant for SwiftBite |
|---|---|
| **Speed of change** | A new feature changed one codebase and was released in one deploy. Meera added promo codes in one afternoon. |
| **One deployment** | One pipeline, one App Service, one thing to roll back (return to the old version). |
| **Real ACID transactions** | Placing the order, saving the payment and marking the promo code as used happened in **one database transaction**. Either all of it happened or none of it. |
| **Simple debugging** | One process, one log, one stack trace (the list of calls at an error). Put a breakpoint and walk through the whole checkout. |
| **Easy refactoring** | Rename a class and the compiler finds every use. There are no API contracts that need versions. |
| **Fast calls** | When ordering code calls pricing code, it is a method call that takes nanoseconds. It is not a network call that takes milliseconds and can fail. |
| **Low cost** | One small App Service plan and one small database. The whole platform cost less each month than the team's coffee. |
| **Little work to run** | No service mesh, no message broker, no distributed tracing to set up. Four engineers could run it. |

> **Watch out!** "Monolith" describes **how you deploy**, not **how well you design**. A monolith can have very clean modules or be a complete mess. Most problems that people blame on monoliths really come from **poor boundaries inside the code**. Remember this. It is the key to [Chapter 2](#services-breaking-monolith).

**A worked example: the promo-code afternoon.** Meera's promo codes changed Ordering, Promotions and Accounts. In the monolith this was one pull request (a set of code changes for review), one migration and one deploy. With five services it would be like this (illustrative):

| | Monolith | Five services |
|---|---|---|
| Changes | One pull request, checked by the compiler | Three pull requests and a new versioned endpoint |
| Data | One transaction | You must decide what happens if the discount is applied but the call to redeem the code fails |
| Time until it is live | One afternoon | Most of a week, with three deploys in the right order |

> **Boundary check:** "monolith first" is advice for a **business area you do not understand well yet** and a **small team**. Sometimes you already know the boundaries. Or some parts really need different runtimes, security zones or release speeds from the first day. Then a few large services can be right.

**Edge cases and exceptions:**

- **Regulated parts.** Card data puts everything that touches it under PCI DSS (the card-industry security rules). Separate it from the start. Better, let a provider such as PayFlow keep the card details, as SwiftBite does.
- **Very different workloads.** Video conversion and a web API should not share a process, even on the first day. They need different machines and scale for different reasons.

### So what actually went wrong on Friday?

Three problems happened together.

**In plain English:** a slow report locked part of the orders table. New orders waited behind the lock. These waiting orders took every database connection the app had. Then all other requests waited for a connection.

**The everyday example:** a supermarket with one car park. A driver stops at the entrance to check his receipt. The line of cars reaches the road.

Even people who only want the pharmacy cannot get in. The car park is full of waiting, not shopping. A driver can at least turn around. A request that waits for a lock just waits until a timeout ends it.

**1. A transaction held locks that it did not need.** The report code put its query inside a `TransactionScope`:

```csharp
// The innocent-looking report code (shape only)
using var scope = new TransactionScope(TransactionScopeAsyncFlowOption.Enabled);
var rows = await _db.Orders
    .Where(o => o.RestaurantId == restaurantId && o.CreatedAt >= from)
    .GroupBy(o => o.CreatedAt.Date)
    .Select(g => new { Day = g.Key, Revenue = g.Sum(o => o.Total), Orders = g.Count() })
    .ToListAsync();
scope.Complete();
```

Here is the trap: **`new TransactionScope()` uses the `Serializable` isolation level by default**. Serializable is the strictest level. It must make sure that nobody can add a row that would change the report's result.

So SQL Server puts **range locks** on the rows that the query reads, and on the gaps between them. There was no index on `(RestaurantId, CreatedAt)`. So the query read a large part of the Orders table and locked ranges as it went.

A new order must **insert** (add) a row into the Orders table. An insert into a locked range must wait. So every checkout waited.

> **Aha!** Azure SQL Database turns on **Read Committed Snapshot Isolation (RCSI)** by default. With RCSI, readers normally do not block writers. That is why the team never saw blocking before. But RCSI only changes the default `READ COMMITTED` level. The report asked for `Serializable`, so the database used the old locking way. One line of code turned off the protection.

**2. Waiting requests used up the whole web server.** Each blocked checkout held an ASP.NET Core request and a **database connection** from the pool. On some synchronous code paths, it also held a thread while it waited.

The default SqlClient pool allows 100 connections for each connection string. In two minutes, blocked checkouts held all 100. Now **every** request that needed the database waited for a connection, including login.

That is why CPU was only 35%. The server was not busy. It was **stuck waiting**.

**3. Everything was shared, so everything failed together.** The report, checkout and login were in the same process, used the same connection pool and used the same database. There was no wall between them. A bad day for one feature became a bad day for all.

Here is the whole chain on Friday night, in order:

```mermaid
sequenceDiagram
  participant Owner as Spice Route owner
  participant Cust as Customers
  participant Web as SwiftBite.Web
  participant Pool as Connection pool
  participant SQL as Azure SQL
  Owner->>Web: Open the report
  Web->>SQL: Serializable query, no index
  Note over SQL: Range locks on Orders
  Cust->>Web: POST /orders
  Web->>Pool: Borrow a connection
  Web->>SQL: INSERT into Orders
  SQL-->>Web: Wait for the lock
  Note over Web,Pool: All 100 connections held
  Cust->>Web: Open login
  Web->>Pool: Borrow a connection
  Pool-->>Web: None free
  Web-->>Cust: Timeout, CPU at 35 percent
```

That is the answer to Meera's question. A report broke login because, in this monolith, **they shared a process, a connection pool and a database**. Sharing is the monolith's biggest strength. It is also its biggest risk.

#### The arithmetic of a full pool

**Little's Law**: things inside a system = arrival rate × time each one stays. It works for connection pools in the same way as for supermarket checkout desks ([Little's Law: the most useful equation you'll ever learn](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn)).

| | Writes to `Orders` per second | Seconds holding a connection | Connections in use |
|---|---|---|---|
| A normal Friday, 7 p.m. | About 3.5 (checkouts, restaurants accepting, riders updating) | 0.05 | About 0.2 |
| Friday, 7:31 p.m. | The same 3.5 | Up to 30, SqlClient's default command timeout | About 105: more than the pool's 100 |

The numbers are illustrative, but the pattern is real: **nothing became busier; everything became slower.**

> **Boundary check:** at the default isolation level, RCSI stops readers and writers from blocking each other. It does not stop writers from blocking writers. It does nothing for code that asks for `Serializable`, `REPEATABLE READ` or hints (extra lock instructions) such as `UPDLOCK`. See [RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions).

**Edge cases and exceptions:**

- **The error message sends you the wrong way.** An empty pool gives "Timeout expired... prior to obtaining a connection from the pool." If you raise `Max Pool Size` to 500, then 500 requests can wait on the same lock. Find what is blocking first.
- **Ending a session undoes its work.** `KILL 87` was instant because the report only read data. A session that has written data for 20 minutes can take as long to undo it. It keeps its locks the whole time.
- **Lock escalation (many small locks become one big lock).** One statement may take enough row locks on one table (about 5,000; check the current docs). They can then become a lock on the whole table. Then every insert waits.

> **Mini-challenge:** After Fix 1, a Partners developer writes `new TransactionScope()` again, around a monthly statement that only reads. RCSI is on. Can the Friday problem happen again?
>
> <details><summary>Answer</summary>
>
> Yes. The default is still `Serializable`, and RCSI does not replace a level that the code asks for. The new index keeps the locked range small. But run it on a busy restaurant at 7:30 p.m. and that restaurant's new orders wait again. The permanent fix is a review rule (or an analyser, a tool that checks code) for every `TransactionScope`.
>
> </details>

### Scaling a monolith: how far can it go?

Further than most people think. Before anyone says "microservices", let us see what you can do with a stronger food truck, and with a few more trucks.

| Technique | Plain-English idea | On Azure | When it helps | When it doesn't |
|---|---|---|---|---|
| **Scale up** | A bigger machine | Move the App Service plan to a larger tier; give Azure SQL more vCores (virtual processors) | CPU or memory is the limit | Cost rises fast; there is always a biggest size; it does not fix locking |
| **Scale out** | More copies of the same app | Add more App Service instances, or add **autoscale** rules on CPU, memory or HTTP queue length | The web servers are the limit | There is still only **one database**; all copies share it |
| **Read replicas** | A read-only copy of the database for heavy reads | Azure SQL **read scale-out** (Premium, Business Critical, Hyperscale) with `ApplicationIntent=ReadOnly`; you can also read geo-replicas (copies in another region) | Reports, search, analytics | Replicas are a little behind; writes still go to the primary (main database) |
| **Caching** | Keep answers that you have already worked out | `IMemoryCache` inside the app, or a shared cache such as **Azure Managed Redis** | Data that is read a lot and changes rarely, like menus | Old data; it is really hard to know when to clear the cache |
| **CDN** | Send fixed files from a server near the user | **Azure Front Door** caching, or Blob Storage behind it | Menu photos, JavaScript, CSS | Does not help API calls that give changing data |
| **Background work** | Do slow things later, not during the request | `BackgroundService` / hosted services, **WebJobs**, or a queue | Emails, resizing images, making reports | You must now handle failures and retries |
| **Bigger database tier** | More database power | Azure SQL **Hyperscale** for very large databases and fast scaling | Data size and amount of work | Cost; there is still only one database that accepts writes |

> **Aha!** Many companies run very large businesses on a well-built monolith. They run many copies of it, with a database that has read replicas and a good cache in front. The question is rarely "can the monolith scale technically?" It is usually "can **40 people** change it safely and quickly?" Remember this question for [Chapter 2](#services-breaking-monolith).

"Then buy the bigger one," says Meera. "I'll sign it today."

"The bigger what?" asks Amit. "On Friday, our server was at 35%."

"So what was full?"

"The line for the database," you say. "A bigger server only waits faster."

**In plain English:** each scaling method helps with a different limit, and none helps with all of them. First find out what is full.

**The everyday example:** a company that cooks for weddings. A bigger oven is scaling up. Three more cooks is scaling out. A table where guests take bread themselves is the read replica. But one head chef still checks every plate. That chef is your one database that accepts writes.

**A worked example: match the fix to what's full** (illustrative numbers):

| Symptom | What's full | Right first move | Wrong first move |
|---|---|---|---|
| App CPU 85%, SQL 30% | Web servers | Scale out to four instances | A bigger database |
| App CPU 35%, SQL waits are lock waits | Locks | Fix the query, index and isolation level | More instances: more requests wait on the lock |
| SQL CPU 90%, mostly menu reads | Database reads | Cache menus; send reports to a replica | Microservices |

> **Boundary check:** scaling out needs **stateless** instances (they keep no user data of their own). It also adds load behind the app. With double the instances you can have double the connections to Azure SQL. Each Azure SQL tier limits the number of workers and sessions at one time. Check these limits before autoscale reaches 20 instances.

**Edge cases and exceptions:**

- **Autoscale is slow on purpose.** It waits until a measure stays high for some time. Then a new instance must start and warm up. For a Friday rush that you expect, plan the scale-out for 6:30 p.m.
- **A late replica looks like a lost order.** If the confirmation page reads a replica, Geeta may not see the order she placed a second ago. Show users their own new data from the primary.

### The big ball of mud

In 1997, Brian Foote and Joseph Yoder described the most common architecture in the world: the **big ball of mud**. This means a large, untidy system with no clear structure, where the code is fixed with quick patches and everything is tangled. Nobody designs one. It grows slowly, one reasonable shortcut at a time.

**In plain English:** you get mud when every part of the code can reach into every other part. No single shortcut is the problem. All of them together are.

**The everyday example:** a kitchen in a student house. In week one, everyone has a shelf. By week ten, three people share one frying pan. Nobody dares to clean the fridge, because nobody knows what belongs to whom.

This is how SwiftBite's monolith could become one:

1. **Month 2:** The Ordering code needs a restaurant's opening hours. Amit reads the `Restaurants` table directly, and does not call the Catalog code. It is quicker.
2. **Month 4:** Promotions needs to know how many orders a customer has. It joins straight onto `Orders`. Quicker.
3. **Month 6:** Delivery adds a `RiderNotes` column to `Orders` because "it is about the order".
4. **Month 9:** Nobody can change the `Orders` table without breaking four features. Nobody knows which four.

Draw these shortcuts and you can see the mud:

```mermaid
flowchart LR
  subgraph CODE["Feature code"]
    cat["Catalog"]
    ord["Ordering"]
    pro["Promotions"]
    del["Delivery"]
  end
  subgraph TABLES["Tables in the one database"]
    rest[("Restaurants")]
    orders[("Orders<br/>now with RiderNotes")]
  end
  m9["Month 9<br/>nobody can change Orders<br/>without breaking four features"]
  cat -->|"owns"| rest
  ord -->|"owns"| orders
  ord -.->|"Month 2 · reads opening hours directly"| rest
  pro -.->|"Month 4 · joins for order counts"| orders
  del -.->|"Month 6 · adds a RiderNotes column"| orders
  orders --- m9
```

Each step was quick and sensible. Together they make a system where **everything depends on everything**. That is the real enemy: not the monolith, but the mud.

The warning signs, in plain English:

- **Tight coupling:** you change one feature and a different one breaks. "I changed the offer banner and the rider app crashed."
- **Shared tables everywhere:** several features read and write the same tables directly, so nobody owns them.
- **Scaling everything for one busy part:** menu reading is 90% of traffic, but you can only scale the whole app, including admin pages that are rarely used.
- **Slow build and test:** waiting for results grows from minutes to most of an hour.
- **Fear of releasing:** many changes are saved up into big, risky releases that happen rarely, on Tuesday morning "just in case".
- **Teams block each other:** several teams wait in line to merge into the same code, and every release needs everyone's approval.
- **One bug, everything stops:** a failure in a small feature breaks everything, like Friday's report.
- **Slow start for new people:** new engineers need weeks to do useful work, because nothing has a clear place.

> **Boundary check:** mud is about **dependencies**, not size. A very large monolith with strict modules is not mud. Six services that read each other's tables are mud. If you split mud into services and do not fix the dependencies, you get **distributed mud**.

**Edge cases and exceptions:**

- **Reports need everyone's data.** Do not let a report join every module's tables on the primary. Give it a replica, or a read model (a copy shaped for reading) that the owners keep up to date. Fixes 3 and 5 below start to do this.
- **Shared reference data.** A `Currencies` table that everyone reads is mostly harmless. It changes rarely, and only by adding. Treat it as a public agreement between modules.

> **Mini-challenge:** Promotions needs "orders by this customer in the last 30 days" for a loyalty discount. The quick way is a join onto `Orders`. What should Amit do instead, inside the monolith?
>
> <details><summary>Answer</summary>
>
> Call a small method that Ordering offers, such as `IOrderHistory.CountRecentOrders(customerId, days)`. The SQL may be the same. But now Ordering owns the query. It can add an index for it, and can change its table without breaking Promotions.
>
> </details>

### The tipping-point scorecard

Feelings are not proof. "The monolith feels slow" has started many expensive rewrites that fixed nothing. Score your system instead. The limits below are **rules of thumb** (rough guides) from experience, not laws. Change them for your situation, but measure honestly.

**In plain English:** count a few signs that you can measure. Let the count choose the next step. Do not argue about feelings.

**The everyday example:** a doctor measures your temperature, blood pressure and pulse. She does not only ask "do you feel ill?" One high number means "come back next week". Five mean you must see a specialist.

| Signal | Healthy | Warning | Tipping point | How to measure |
|---|---|---|---|---|
| Build + test time on CI (the automatic build server) | Under 10 min | 10–30 min | Over 30 min | CI pipeline duration |
| How often you deploy | Daily or more | Weekly | Every two weeks or less, because of fear | Release history |
| Change failure rate (share of deploys that cause trouble) | Under 15% of deploys cause an incident or rollback | 15–30% | Over 30% | Incidents per deploy |
| Teams adding code to one codebase | 1–2 | 3–4 | 5 or more | Git history, CODEOWNERS |
| Merge conflicts / release planning | Rare | A problem every week | A problem every day; a "release train" meeting (to plan one shared release) | Ask the team |
| Blast radius (how far a failure spreads) | Failures stay in one feature | Sometimes spread | Small features often stop the whole site | Post-incident reviews |
| Scaling mismatch | Load is spread across features | One feature has most of the load | You scale the whole app for one busy path with over \~70% of load | APM (monitoring tool) traffic for each endpoint |
| Shared-table coupling | Each table has one owner module | Some joins across modules | Main tables written by 3+ modules | Search the code for table use |
| Time for a new person to make a first real change | Days | 1–2 weeks | Over a month | Ask new joiners |
| Time from commit to the live system | Hours | Days | Weeks | Delivery metrics |

**How to read your score:**

- **0–2 tipping points:** Keep the monolith. Fix the specific problems (indexes, caching, a read replica, tests). You are fine.
- **3–4 tipping points:** It is time to **make modules inside the monolith**. Draw clear boundaries inside it, give each table an owner, and stop shortcuts between modules. This is the [modular monolith](#services-breaking-monolith).
- **5 or more:** Start to move out the **most painful** part, using the Strangler Fig pattern (replace an old system piece by piece). Do one service at a time, with proof. That is [Chapter 2](#services-breaking-monolith).

> **Try this yourself:** Score a system that you work on today, honestly, with the table. Then ask a teammate to score it alone. If your scores differ by more than two, that difference is useful. It means not everyone can see the problem, and you should fix that first.

At month 5, SwiftBite has **one** tipping point: blast radius. The build takes 9 minutes, there is one team, and they deploy every week. The right move is **not** microservices. It is to fix the outage properly and make the monolith stronger. You will do that next.

**A worked example: scoring SwiftBite twice** (year-1 numbers come from the end of this chapter; the others are illustrative):

| Signal | Month 5 | Year 1 |
|---|---|---|
| Build + test time | 9 min: healthy | 50 min: **tipping point** |
| Teams in one codebase | 1: healthy | 6: **tipping point** |
| Blast radius | A report stopped the site: **tipping point** | A Promotions offer stopped checkout: **tipping point** |
| Shared-table coupling | A few joins across modules: warning | `Orders` written by seven features: **tipping point** |
| **Tipping points (all ten signals)** | **1** | **6** |

The codebase and founders are the same. What changed was the team size and the coupling. For example, one team became six, and seven features now write to `Orders`.

> **Boundary check:** the scorecard tells you **that** something hurts, and how much. It does not tell you **which** part to move out. Use it to choose between fix, make modules, and move out. Use your knowledge of the business to choose what.

**Edge cases and exceptions:**

- **Cheating the numbers.** If you skip the slow tests, the build "falls" to 8 minutes. Measure the pipeline that you really release with.
- **One bad row that cannot wait.** A failure that stops payments every month needs to be separated now, even if every other row is green.

> **Mini-challenge:** A team has two tipping points: a 35-minute build, and menu reading at 75% of traffic. Meera wants a Catalog service. What should they do first?
>
> <details><summary>Answer</summary>
>
> Two small, direct fixes. First, run build steps at the same time and cache them. Second, cache menus (in memory or in Azure Managed Redis) and put photos on a CDN, so that browsing hardly touches the app. Two tipping points means "fix specific problems". Think about moving a part out only if the numbers stay bad.
>
> </details>

## Monolith vs microservices

Friday's outage raises a fair question: would microservices have stopped it? Partly. But they would also bring problems that SwiftBite was not ready for. Here are this chapter's problems, side by side.

| Problem | In SwiftBite's monolith | In a microservices design | Verdict at 50k users |
|---|---|---|---|
| **A report locks orders** | Same database, same tables: a bad report blocks checkout | Reports would be in a separate service with its own data store for reading, so they could not lock Ordering's tables | Microservices separate this better. But a **read replica** gives most of the benefit for much less money |
| **One feature uses up shared resources** | One connection pool, one thread pool: everyone waits | Each service has its own pools; failures stay in one place (if you add timeouts and circuit breakers) | Microservices are better here, **if** you build them to survive failures ([Chapter 5](#services-resilience)) |
| **Scaling one busy path** | Scale the whole app | Scale only the Catalog service | Microservices are better, but the whole app is still small and cheap to scale |
| **Placing an order as all-or-nothing** | One ACID transaction across orders, payments and promos | A workflow across services (saga) with undo steps. Data agrees only after a short time | **The monolith is clearly better**. Transactions across services are hard ([Chapter 5](#services-resilience)) |
| **Finding why a checkout failed** | One stack trace, one log | Logs in many services; needs correlation IDs and tracing | **The monolith is better** ([Chapter 4](#services-observability)) |
| **Releasing a feature that changes three areas** | One pull request, one deploy | Three teams, three deploys, API versions, planning together | **The monolith is better** at this team size |
| **Running it** | One app, one database | Many apps, a message broker (the server that passes messages), a gateway, many databases | **The monolith is better** with four engineers |
| **Cost** | One small plan and database | Many resources, and the people to run them | **The monolith is better** |

> **Aha!** Microservices do not remove complexity (how hard a system is). They **move** it. A tangled monolith has complexity inside the code. Microservices have it between the parts: networks, API agreements, data that agrees late. Moving it is worth it only when the old kind hurts more than the new kind would. With 50,000 users and four engineers, it does not.

**In plain English:** microservices solve the problems of sharing by not sharing. The price is that everything that was easy *because* you shared becomes harder: transactions, debugging, refactoring. For example, Meera's promo codes took one afternoon. With five services, they would take most of a week.

**The everyday example:** one family house compared with a row of flats. A broken water pipe in one flat does not flood the others. But there is no shared fridge, and a family dinner needs everyone to agree on a date.

In software, you decide where the walls go, and a wall in the wrong place is worse than no wall.

> **Boundary check:** microservices keep failures separate only if you **build** that protection: timeouts, circuit breakers, bulkheads (separate resource limits) and asynchronous messaging (send and do not wait). If checkout calls a slow Reporting service and waits, it fails just like the monolith did, only across a network.

> **Mini-challenge:** An investor asks Meera, "Would microservices have stopped Friday's outage?" What should she say in two sentences?
>
> <details><summary>Answer</summary>
>
> "Partly, but a replica, an index and a background job gave us the same protection in a few weeks, without running many services. We will split when team size and coupling need it, and we measure that every month."
>
> </details>

So the decision is: **keep the monolith, fix the outage, and build habits that keep the mud away.**

## The Azure solution

First comes the whole picture, then the folders and the checkout, and then the repair of Friday.

### SwiftBite's MVP architecture

```mermaid
flowchart TB
  U["Customers, riders and restaurants<br/>web and mobile"]
  subgraph RG["Resource group rg-swiftbite-prod"]
    APP["Azure App Service<br/>SwiftBite.Web, ASP.NET Core<br/>2+ instances, autoscale"]
    SQL[("Azure SQL Database<br/>sqldb-swiftbite<br/>primary")]
    RO[("Read replica<br/>ApplicationIntent=ReadOnly<br/>reports only")]
    BLOB["Blob Storage<br/>menu photos"]
    AI["Application Insights<br/>+ Log Analytics"]
    KV["Key Vault<br/>PayFlow API key"]
  end
  U --> APP
  APP -- "managed identity, Entra auth" --> SQL
  APP -- "reports" --> RO
  APP -- "managed identity" --> BLOB
  APP -- "managed identity" --> KV
  APP -.-> AI
```

Meera points at the two instances. "Why do we pay for two? On a Tuesday, one is enough."

"And when Azure does maintenance on that one?" asks Amit.

She thinks about it. "Then nobody gets dinner. All right, two."

Each part has to answer that kind of question. The middle column does it:

| Resource | Why SwiftBite uses it | Key settings |
|---|---|---|
| **App Service plan + web app** | Azure runs the web hosting for ASP.NET Core: no VMs (virtual machines), built-in TLS (encrypted connections), scaling, deployment slots | Linux, at least 2 instances in production, **Always On**, **health check path**, **ARR affinity off** |
| **Azure SQL Database** | Table data with ACID transactions, automatic backups, high availability built in | vCore model; RCSI on (the default); Entra-only authentication (sign-in with Microsoft Entra ID only) |
| **Read replica** | Heavy reads such as reports run on a copy, never on the primary | Read scale-out on a tier that includes it, or a geo-replica |
| **Blob Storage** | Cheap, safe storage for menu photos | Public access off; later served through a CDN |
| **Application Insights** | Records requests, calls to other systems, errors and live metrics from the first day | Connected to a Log Analytics workspace (where logs are stored) |
| **Key Vault** (a safe store for secrets) | The one secret SwiftBite cannot avoid: the PayFlow API key | Azure RBAC permission model (access given by role) |
| **Managed identity** | The app signs in to SQL, Storage and Key Vault without passwords | System-assigned on the web app |

> **Why App Service, and not Container Apps?** SwiftBite has one app and four engineers. App Service takes plain code, keeps it awake and swaps slots at a release. Container Apps wants an image, which somebody must build, scan and update. Its strength is scaling many services one by one, and there's only one here. **I'd change when** several parts need their own speed, or workers must go to zero at night. [Duel in detail](#why-app-service/h-app-service-or-container-apps)

> **Watch out!** See what is **not** in the connection strings (the text that says how to connect): passwords. From the first day, the app uses its **managed identity** to sign in to Azure SQL and Storage. It costs nothing extra, and it closes the most common security hole. [Chapter 10](#services-security) shows why this matters so much.

**In plain English:** the design has a web host and a database that Azure manages. It has a place for files, a place for the one secret, and monitoring data from the first deploy. Azure runs each part. So four engineers can work on food delivery, not on servers.

**The everyday example:** a ready-made food stall in a food hall. The owner of the hall looks after electricity and fire alarms. You bring the menu and the chefs. You cannot knock down walls, but you can open on Monday.

**A worked example: Geeta's 7:15 p.m. order.** App Service sends her request to either healthy instance (no affinity). Checkout signs in to Azure SQL with the managed identity's token (a short-lived proof of identity). It saves the order, promo and payment in one transaction on the primary.

Application Insights records the request, the SQL call and the PayFlow call under one operation ID. Later, Spice Route's earnings page reads the replica, so it never competes with her new order.

> **Boundary check:** this design is in **one region**. Two instances can survive a bad VM or the loss of one datacentre (if the plan supports spreading across zones). They cannot survive the loss of a whole region. That is a sensible risk with 50,000 users. [Chapter 11](#services-scale) looks at it again.

> **Why Blob Storage for the menu photos, and not the SQL database?** One database for everything sounds simple. But each photo would go through the log and the backups of the most expensive part. Browsers couldn't fetch it directly, and a CDN couldn't help later. The price: photo and row are no longer in one transaction. **I'd change when** the files are few and tiny, and must change together with their row. [Duel in detail](#why-storage/h-blob-storage-or-the-database)

**Edge cases and exceptions:**

- **Tokens expire.** With `Active Directory Default`, SqlClient gets new tokens for you. Code that gets one token at start and keeps using it fails when it expires, usually about an hour later.
- **The secret you cannot avoid.** PayFlow does not accept Entra tokens, so its key must be stored somewhere. A Key Vault reference in the App Service settings keeps it out of code and Git.

### A tidy monolith: folder structure

The most useful thing you can do on the first day is to sort code **by business feature, not by technical layer**. A "Controllers / Services / Repositories" layout puts Ordering's code in three different places and mixes it with everyone else's.

A feature layout keeps each business area together. For example, when Meera changes the promo codes, she opens one folder, not three. This makes the boundaries visible, and makes the split in Chapter 2 much cheaper.

```text
SwiftBite/
+-- src/
|   +-- SwiftBite.Web/
|       +-- Program.cs
|       +-- Features/
|       |   +-- Catalog/          # menus, search
|       |   |   +-- CatalogEndpoints.cs
|       |   |   +-- MenuQueries.cs
|       |   |   +-- Restaurant.cs
|       |   +-- Ordering/         # cart, checkout
|       |   |   +-- OrderingEndpoints.cs
|       |   |   +-- PlaceOrder.cs
|       |   |   +-- Order.cs
|       |   +-- Payments/         # PayFlow integration
|       |   +-- Delivery/         # dispatch, rider tracking
|       |   +-- Promotions/       # promo codes, discounts
|       |   +-- Accounts/         # customers, sign-in
|       |   +-- Partners/         # portal, reports
|       +-- Infrastructure/
|       |   +-- SwiftBiteDbContext.cs
|       |   +-- BlobPhotoStore.cs
|       +-- appsettings.json
+-- tests/
|   +-- SwiftBite.UnitTests/
|   +-- SwiftBite.IntegrationTests/
+-- infra/
    +-- main.bicep
```

> **Aha!** Folder structure is architecture that you can see. When a pull request from the Promotions folder changes a file in the Ordering folder, the reviewer should feel a small warning. That small warning, a thousand times, keeps the mud away.

**In plain English:** keep everything about one business area in one folder, so the shape of the code matches the business.

**The everyday example:** a hospital organised by department, not by type of equipment. The heart doctor finds everything on one corridor.

> **Boundary check:** folders are a **habit**, not a lock. Nothing forces the rule. To force it, add tests that stop the build, as in [Step 2: enforce the boundaries with architecture tests](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests).

**Edge cases and exceptions:**

- **Code that belongs to nobody.** Logging, the `DbContext` and money helpers go in a small `Infrastructure` folder. Be careful if it grows faster than the features.
- **A feature that needs three others.** Checkout needs Catalog, Promotions and Payments. That is fine, if it calls their public methods and never their tables.

### Placing an order: the monolith's superpower

Here is the checkout endpoint. See how simple the transaction is. You will miss this most when you go distributed.

```csharp
// Features/Ordering/PlaceOrder.cs  (shape only — check names against your package versions)
public static class PlaceOrder
{
    public record Request(Guid CustomerId, Guid RestaurantId, List<LineItem> Items, string? PromoCode);
    public record LineItem(Guid MenuItemId, int Quantity);

    public static async Task<IResult> Handle(
        Request req, SwiftBiteDbContext db, IPaymentGateway payments, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);   // READ COMMITTED (RCSI)

        var prices = await db.MenuItems
            .Where(m => req.Items.Select(i => i.MenuItemId).Contains(m.Id))
            .ToDictionaryAsync(m => m.Id, m => m.Price, ct);

        var order = Order.Create(req.CustomerId, req.RestaurantId,
            req.Items.Select(i => (i.MenuItemId, i.Quantity, prices[i.MenuItemId])));

        if (req.PromoCode is not null)
        {
            var promo = await db.PromoCodes.SingleAsync(p => p.Code == req.PromoCode, ct);
            order.ApplyDiscount(promo.Redeem(req.CustomerId));   // marks the code as used
        }

        db.Orders.Add(order);
        await db.SaveChangesAsync(ct);

        var charge = await payments.ChargeAsync(order.Id, order.Total, ct);  // external call
        order.MarkPaid(charge.Reference);
        await db.SaveChangesAsync(ct);

        await tx.CommitAsync(ct);   // order, promo use and payment record: all or nothing
        return Results.Created($"/orders/{order.Id}", new { order.Id, order.Total });
    }
}
```

One transaction covers the order, the promo code use and the payment record. If anything fails, everything is undone. No sagas, no undo steps, no data that agrees late.

**In plain English:** a transaction is a promise of "all or nothing". Inside one database you get it almost for free.

**The everyday example:** a bank cashier takes your cheque. She stamps it, adds the money to your account and files the paper. If the printer breaks, she cancels all of it.

But she doesn't phone another bank in the middle. SwiftBite's checkout does: it calls PayFlow inside the transaction, and PayFlow is not part of the "all or nothing". If the last save fails after PayFlow has answered:

| Effect | After the rollback |
|---|---|
| Order row, promo code use, payment record | Gone |
| Geeta's card, charged by PayFlow | **Still charged** |

That last row is where the problem in [Chapter 5](#services-resilience) begins.

**Edge cases and exceptions:**

- **A deleted menu item.** `prices[i.MenuItemId]` throws `KeyNotFoundException` and the customer gets a 500 (server error). Check for the item and return a `409` (conflict) with a clear message.
- **Two customers, one code that can be used once.** With RCSI both can read it as unused. Without protection, both updates succeed. Add a rowversion token (a number that changes on each update) to `PromoCode`, or a unique constraint on redemptions (uses of the code).

Here is the same checkout as a list of calls in order. See where PayFlow is:

```mermaid
sequenceDiagram
  participant App as Customer app
  participant Web as PlaceOrder endpoint
  participant DB as Azure SQL
  participant PF as PayFlow
  App->>Web: POST /orders
  Web->>DB: Begin transaction, RCSI
  Web->>DB: Read menu prices
  Web->>DB: Redeem the promo code
  Web->>DB: Insert the order
  Web->>PF: Charge the total
  Note over Web,DB: Locks and a connection held
  PF-->>Web: Charge reference
  Web->>DB: Mark the order paid
  Web->>DB: Commit, all or nothing
  Web-->>App: 201 Created
```

> **Watch out!** There is a hidden problem in that code: **a call to PayFlow, an outside system, inside a database transaction**. While PayFlow works (sometimes for seconds), the transaction keeps its locks and a pooled connection. There is also a harder question: if PayFlow does not answer in time, was the card charged or not? With 50,000 users this is acceptable. With 3 million users it causes the double payment crisis in [Chapter 5](#services-resilience). For now, note it and continue.

### Fixing Friday: five changes, in order of urgency

Here are the five fixes, in the order they were added:

```mermaid
timeline
  title Fixing Friday, from that night to next month
  That night : Fix 1 · drop the Serializable transaction from the report
  Saturday : Fix 2 · add an index on RestaurantId and CreatedAt
  Next week : Fix 3 · send reports to a read replica : Fix 4 · timeouts and cancellation everywhere
  Next month : Fix 5 · pre-compute earnings in a background job every 15 minutes
```

**In plain English:** first stop the damage, then make sure it cannot happen again. Each early fix is quick and gives time for the next one.

**The everyday example:** a broken water pipe. First turn off the water (Fix 1). Replace the broken part (Fix 2). Protect the pipes (Fixes 3 and 4). Then change the pipe layout, so a break upstairs cannot flood the kitchen (Fix 5).

**Fix 1 (that night): remove the serializable transaction.** Reports need no transaction at all. With RCSI, a normal query reads a consistent snapshot (a fixed view of the data) and does not block writers.

```csharp
// Features/Partners/EarningsReport.cs (fixed, shape only)
var rows = await _reportsDb.Orders            // note: a separate, read-only DbContext (Fix 3)
    .AsNoTracking()
    .Where(o => o.RestaurantId == restaurantId && o.CreatedAt >= from && o.CreatedAt < to)
    .GroupBy(o => o.CreatedAt.Date)
    .Select(g => new EarningsRow(g.Key, g.Sum(o => o.Total), g.Count()))
    .ToListAsync(ct);
```

> **Aha!** If you really need a `TransactionScope`, set the isolation level yourself: `new TransactionScope(TransactionScopeOption.Required, new TransactionOptions { IsolationLevel = IsolationLevel.ReadCommitted }, TransactionScopeAsyncFlowOption.Enabled)`. Make it a code review rule: **no `TransactionScope` without a stated isolation level**.

**Fix 2 (Saturday): add the missing index.** The report filtered by restaurant and date, so give it an index that matches.

```sql
CREATE INDEX IX_Orders_Restaurant_CreatedAt
    ON dbo.Orders (RestaurantId, CreatedAt)
    INCLUDE (Total)
    WITH (ONLINE = ON);
```

Now the report reads only a small part of the table, not a large part. It takes milliseconds, not seconds.

There is also a smaller benefit. Even with `Serializable`, a query that uses a narrow index range locks only that range: one restaurant and one period of dates. Orders for other restaurants do not wait. Orders for Spice Route would still wait, which is why Fix 1 comes first.

**Fix 3 (next week): send reports to a read replica.** Even a good report competes with checkout for CPU and IO on the primary. So reports get their own connection string that points to a read-only replica:

```json
// appsettings.Production.json (shape only)
{
  "ConnectionStrings": {
    "SwiftBite": "Server=tcp:sql-swiftbite.database.windows.net;Database=sqldb-swiftbite;Authentication=Active Directory Default;Encrypt=True",
    "SwiftBiteReports": "Server=tcp:sql-swiftbite.database.windows.net;Database=sqldb-swiftbite;Authentication=Active Directory Default;Encrypt=True;ApplicationIntent=ReadOnly"
  }
}
```

```csharp
// Program.cs (shape only)
builder.Services.AddDbContext<SwiftBiteDbContext>(o =>
    o.UseSqlServer(builder.Configuration.GetConnectionString("SwiftBite"),
        sql => sql.CommandTimeout(15)));   // no automatic retries: PlaceOrder opens its own transaction

builder.Services.AddDbContext<ReportsDbContext>(o =>
    o.UseSqlServer(builder.Configuration.GetConnectionString("SwiftBiteReports"),
        sql => sql.CommandTimeout(30).EnableRetryOnFailure())   // reads are safe to retry
     .UseQueryTrackingBehavior(QueryTrackingBehavior.NoTracking));
```

`ApplicationIntent=ReadOnly` sends the connection to a readable copy, on tiers that support read scale-out. The trade-off: replicas can be a short time behind the primary, so a report may miss the newest order. For an earnings report that is perfectly fine.

For "show me the order I just placed" it is not, so that still reads the primary.

**Fix 4 (next week): timeouts (time limits) everywhere.** A request that waits forever also holds resources forever. SwiftBite adds:

- a **command timeout** (time limit for a database command) on every DbContext: 15 seconds for transaction work, 30 for reports;
- a request timeout in ASP.NET Core for slow endpoints;
- **cancellation tokens** (a "stop now" signal) passed all the way down, so when a client stops waiting, the database query stops too.

```csharp
// Program.cs (shape only)
builder.Services.AddRequestTimeouts(o =>
{
    o.DefaultPolicy = new RequestTimeoutPolicy { Timeout = TimeSpan.FromSeconds(20) };
    o.AddPolicy("reports", TimeSpan.FromSeconds(45));
});
app.UseRequestTimeouts();
```

**Fix 5 (next month): make reports a background job.** The restaurant owner presses refresh five times. The real fix is to **not calculate the report when he asks**. A hosted service calculates daily earnings every 15 minutes and saves them in a small summary table. The page reads the summary immediately.

```csharp
// Features/Partners/EarningsSummaryJob.cs (shape only)
public sealed class EarningsSummaryJob(IServiceScopeFactory scopes, ILogger<EarningsSummaryJob> log)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(15));
        while (await timer.WaitForNextTickAsync(ct))
        {
            try
            {
                using var scope = scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<SwiftBiteDbContext>();
                await db.Database.ExecuteSqlRawAsync("EXEC dbo.RefreshEarningsSummary", ct);
                log.LogInformation("Earnings summary refreshed");
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogError(ex, "Earnings summary refresh failed; trying again next tick");
            }
        }
    }
}
```

> **Watch out!** A `BackgroundService` runs on **every** instance of the web app. With three instances, the job runs three times. This refresh is idempotent (safe to repeat), so that wastes work but does no harm. For anything that sends emails or charges money, it is a bug. Use a lease (a short lock that only one instance can hold: a blob lease or a database lock), or one single **WebJob**. Later you can move the job to Azure Functions.

> **Boundary check:** calculating in advance gives safety but older data: earnings can be 15 minutes old. That is right for a daily total. It is wrong for "has my last order been paid?", which still reads the primary with a small, indexed query.

**Edge cases and exceptions:**

- **A job that fails can stop the app.** This is true since .NET 6. By default, an error that nobody catches in a `BackgroundService` stops the whole host, and the website with it. That is why the loop catches and logs errors.
- **Automatic retries and your own transactions.** You may start a transaction with `BeginTransactionAsync`. EF Core's `EnableRetryOnFailure()` refuses it, unless the whole unit runs inside the execution strategy (EF Core's retry wrapper). Running the order unit again would call PayFlow again. So automatic retries are only on the read-only reports context.
- **A replica that does not exist.** General Purpose, the tier in the Bicep below, has no read scale-out. There, `ApplicationIntent=ReadOnly` goes to the primary without any warning. Fix 3 needs Premium, Business Critical, Hyperscale or a geo-replica. `SELECT DATABASEPROPERTYEX(DB_NAME(), 'Updateability')` returns `READ_ONLY` on a real replica.

> **Mini-challenge:** On the night of a cricket match, SwiftBite scales out to three instances. Restaurants get their "daily earnings" email three times. Why, and what is the smallest fix?
>
> <details><summary>Answer</summary>
>
> The email job is a `BackgroundService`, so it runs once on each instance. Take a lease first (a blob lease or `sp_getapplock`), so only one instance sends. Also record "sent for restaurant R on date D", so a second run sends nothing. Later, move it to one WebJob, or an Azure Function that starts on a timer.
>
> </details>

### Infrastructure as code from day one

Clicking in the Azure portal (the web screen) is fine for learning. For production, SwiftBite describes everything in **Bicep**. Then the environment can be built again, reviewed and versioned like code.

```bicep
// infra/main.bicep  (shape only — check resource API versions against current docs)
param location string = resourceGroup().location
param sqlAdminGroupObjectId string   // Entra group that administers SQL
param sqlAdminGroupName string = 'sg-swiftbite-sql-admins'

resource logs 'Microsoft.OperationalInsights/workspaces@2022-10-01' = {
  name: 'log-swiftbite-prod'
  location: location
  properties: { retentionInDays: 30 }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: 'appi-swiftbite-prod'
  location: location
  kind: 'web'
  properties: { Application_Type: 'web', WorkspaceResourceId: logs.id }
}

resource plan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: 'asp-swiftbite-prod'
  location: location
  kind: 'linux'
  sku: { name: 'P1v3', capacity: 2 }        // two instances from day one
  properties: { reserved: true }
}

resource web 'Microsoft.Web/sites@2023-12-01' = {
  name: 'app-swiftbite-prod'
  location: location
  identity: { type: 'SystemAssigned' }       // the app's own identity, no passwords
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    clientAffinityEnabled: false              // no sticky sessions
    siteConfig: {
      linuxFxVersion: 'DOTNETCORE|8.0'
      alwaysOn: true
      healthCheckPath: '/health'
      minTlsVersion: '1.2'
      appSettings: [
        { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsights.properties.ConnectionString }
      ]
    }
  }
}

resource sqlServer 'Microsoft.Sql/servers@2021-11-01' = {
  name: 'sql-swiftbite'
  location: location
  properties: {
    administrators: {
      administratorType: 'ActiveDirectory'
      azureADOnlyAuthentication: true         // no SQL passwords at all
      login: sqlAdminGroupName
      sid: sqlAdminGroupObjectId
      tenantId: subscription().tenantId
      principalType: 'Group'
    }
    minimalTlsVersion: '1.2'
  }
}

resource sqlDb 'Microsoft.Sql/servers/databases@2021-11-01' = {
  parent: sqlServer
  name: 'sqldb-swiftbite'
  location: location
  sku: { name: 'GP_Gen5_2', tier: 'GeneralPurpose' }
}

resource photos 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: 'stswiftbitephotos'
  location: location
  kind: 'StorageV2'
  sku: { name: 'Standard_ZRS' }
  properties: { allowBlobPublicAccess: false, minimumTlsVersion: 'TLS1_2' }
}

// Let the web app's identity read and write blobs
resource blobRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: photos
  name: guid(photos.id, web.id, 'blob-contributor')
  properties: {
    principalId: web.identity.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions',
      'ba92f5b4-2d11-453d-a403-e96b0029c9fe')   // Storage Blob Data Contributor
  }
}
```

Two steps happen outside Bicep, one time only. Give the app's identity access inside the database (a SQL user created from Entra). And run the EF Core migrations (database changes) from the pipeline.

```sql
-- Run once, connected as a member of the Entra SQL admin group
CREATE USER [app-swiftbite-prod] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [app-swiftbite-prod];
ALTER ROLE db_datawriter ADD MEMBER [app-swiftbite-prod];
```

"I can click all that together before lunch," says Amit.

"And the second time?" you ask. "When production is gone, and it's 2 a.m.?"

Amit thinks of all the small switches. "Then I'd like to read it, not remember it."

**In plain English:** infrastructure written as code builds production, and builds it again after a disaster. It also shows reviewers exactly what changed.

**The everyday example:** a written recipe compared with the chef's memory. Memory works until she is on holiday and another cook guesses the amount of salt.

> **Boundary check:** Bicep describes **Azure resources**, not what is **inside** them. Database users, migrations and the app's code need their own pipeline steps, as above. For example, the file creates the database, but the `Orders` table comes from a migration.

**Edge cases and exceptions:**

- **Changes made by hand in the portal (drift).** Someone turns Always On off at 2 a.m. The next deployment turns it on again without any message, and nobody learns that it was off. Run `az deployment group what-if` in the pipeline to show such differences.
- **Incremental mode leaves extra resources.** A resource group deployment never deletes resources that are not in the file. So a test database made by hand stays, and you keep paying. Use deployment stacks or regular clean-ups (check the current docs).

> **Try this yourself:** Deploy a "hello world" ASP.NET Core app to App Service with a system-assigned managed identity. Add an Azure SQL database with Entra-only authentication, and the connection string `Authentication=Active Directory Default`. Prove that it works with **no password anywhere**. Then delete the resource group. It takes about 30 minutes, and you will not want SQL passwords again.

### App Service settings that save you at 2 a.m.

All of these are small switches. Read the last column first: each line there is a bad night that you don't have.

| Setting | What it does | Why it matters |
|---|---|---|
| **Always On** | Keeps the app loaded even with no traffic | Without it, the first request after a quiet time waits for a slow cold start (the app loading again) |
| **Health check path** | App Service calls `/health` and stops sending traffic to unhealthy instances | A stuck instance stops getting traffic automatically |
| **ARR affinity off** | No "sticky sessions" (a user is not tied to one instance) | Load spreads evenly; you can replace instances freely |
| **At least 2 instances** | Two copies always running | Azure maintenance or one bad instance does not stop you |
| **Zone redundancy** (on supported plans) | Spreads instances across availability zones (separate datacentres in one region) | Survives the failure of one datacentre in the region |
| **Autoscale rules** | Adds instances based on CPU, memory or HTTP queue length; removes them when quiet | Handles the Friday rush without paying for it all week |
| **Deployment slots** | A staging (test) copy that you swap into production | Releases with no downtime ([Chapter 9](#services-deployments)) |

**In plain English:** a few switches change "it runs" into "it keeps running while you sleep". **The everyday example:** a pilot's checklist before a flight. No item is clever, but if you skip one, there may be a serious accident report later.

**A worked example:** at 2 a.m. instance B has a memory leak (it uses more and more memory) and starts to time out. With a health check path, App Service stops sending requests to B after a set number of failures, and customers on A see nothing.

Without it, B keeps half the traffic until someone wakes up.

> **Boundary check:** the `/health` endpoint below checks SQL. So a short database problem makes **every** instance fail the check at once. App Service limits how many instances it removes together (check the current docs). Still, keep the check cheap and fast. With only one instance, there is no other place to send traffic.

Also one ASP.NET Core habit: a real health check that tests the things the app needs.

```csharp
// Program.cs (shape only)
builder.Services.AddHealthChecks()
    .AddDbContextCheck<SwiftBiteDbContext>("sql", tags: ["ready"]);

app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = c => c.Tags.Contains("ready") });
```

### Pros, cons and trade-offs of the monolith on Azure

Meera reads the column with the pros and closes the laptop. "So we keep it forever."

"Read the last column too," you say.

She opens the laptop again. "Fine *until*. Ideal *until*. Who tells us when it's *until*?"

"The scorecard. We measure it every month."

| | Pros | Cons | Trade-off to watch |
|---|---|---|---|
| **App Service** | Azure runs it; slots, autoscale, easy TLS, very good .NET support | Less control than containers; you can only scale the whole app | Ideal until different parts need very different scaling |
| **One Azure SQL database** | ACID transactions, one schema (table design), simple joins, mature tools | Only one database accepts writes; shared tables lead to coupling | Read replicas and caching make it last much longer |
| **One codebase** | Fast refactoring, one build, one deploy | Build time and merge problems grow with the team | Feature folders and module rules delay the problems |
| **One process** | Calls in nanoseconds, simple debugging | Shared thread pool and connection pool: everything fails together | Timeouts, bulkheads and background jobs limit the blast radius |
| **Cost** | The lowest possible bill | At large size, scaling the whole app for one busy part wastes money | Fine until one feature has most of the load |

## Production war stories

After that Friday, Amit starts a list of small troubles. "The big ones get a meeting," he says. "The small ones come back." These are three of them.

> **Production war story:** **The 7 a.m. slowness.** For weeks, the first customers each morning said the app took 20 seconds to load, and was fine after that. Nobody could repeat it during office hours. The cause: **Always On** was off on an app that started as a staging (test) app and became production. After quiet hours, App Service unloaded the app. The first request then paid for starting up, building the EF Core model and opening new database connections. **Lesson:** turn on Always On in production, add a warm-up path, and set and test your settings with infrastructure as code, not from memory.

> **Production war story:** **Logged out at random.** When SwiftBite first went from one instance to three, customers were logged out in the middle of checkout. Login sessions were stored in server memory, and requests went to different instances. Someone "fixed" it by turning **ARR affinity** on, which tied each user to one instance. Then that instance restarted during an Azure update, and all its users were logged out at once. **Lesson:** keep web instances stateless. Keep session data in a shared store (a distributed cache or the database) and keep ARR affinity off. Use the standard ASP.NET Core data protection setup with keys stored in one central place, so every instance can read every cookie.

> **Production war story:** **The email that slowed checkout.** Order confirmation emails were sent **inside** the checkout request. One evening the email company became slow, 8 seconds for each call, and checkout took 9 seconds. Customers pressed "Place order" again. **Lesson:** work that does not have to happen before you answer the user should not happen in the request. Put it on a queue or a background job. (SwiftBite learns this properly, at a much larger size, in [Chapter 6](#services-messaging).)

## Interview corner

Say your own answer aloud before you read ours. Then make it shorter.

**Q: Why might you deliberately start a new product as a monolith?**
Because you do not know the right service boundaries yet. A monolith lets you change fastest, gives real ACID transactions, is simple to debug and costs little. It is also much cheaper to move a boundary inside one codebase than between services. You split later, based on real proof. More in the [junior and mid-level interview bank](#services-interview-junior).

**Q: A report is slowing down your checkout. What do you do, without microservices?**
First find the cause (blocking, CPU, IO). Then remove transactions or strict isolation levels that you do not need. Add the right indexes. Move reports to a read replica with `ApplicationIntent=ReadOnly`. Set timeouts. Calculate reports in advance in the background, not when someone asks.

**Q: What's the difference between scaling up and scaling out, and what doesn't scaling out fix?**
Scaling up means a bigger machine. Scaling out means more copies. Scaling out the web servers does not fix a database limit, shared locking, or data in memory that the instances do not share.

**Q: What is a "big ball of mud", and how do you recognise one?**
It is a system with no clear structure inside, where everything depends on everything. Signs: a change in one area breaks other areas, many modules write the same tables, builds are slow, people fear releases, and small failures stop the whole system. Measure it with signs such as build time, change failure rate and blast radius, not with your feelings.

**Q: Is a monolith the same thing as bad architecture?**
No. "Monolith" describes the unit that you deploy. A **modular monolith** with strict boundaries inside can be excellent architecture. Many "monolith problems" are really "missing boundaries" problems, and microservices alone do not fix them. See [Chapter 2](#services-breaking-monolith) and the [senior interview bank](#services-interview-senior).

## Check your understanding

1. During Friday's outage, why was CPU only 35%?

<details><summary>Answer</summary>

The server was waiting, not working. Requests held threads and connections while they waited for locks. Low CPU with high latency (long waits) usually means a lock, a pool or a slow system that the app depends on.

</details>

2. What if Amit had raised `Max Pool Size` to 1,000 at 7:35 p.m.?

<details><summary>Answer</summary>

More requests would wait on the same lock, with more sessions for Azure SQL to hold. The same outage with more load. A bigger pool helps only when connections are used for a short time and there are too few.

</details>

3. RCSI is on. Which can make an `INSERT` into `Orders` wait: a plain `SELECT`, a `SELECT` inside `new TransactionScope()`, or another session's open insert into the same key range?

<details><summary>Answer</summary>

The last two. A plain `SELECT` reads row versions (saved copies of rows) without shared locks. The `TransactionScope` uses `Serializable` by default. Writers still block writers.

</details>

4. Does scaling out from two instances to six fix Friday?

<details><summary>Answer</summary>

No. The locks are in the one shared database. Six instances means six pools waiting on the same lock.

</details>

5. For the earnings page: the primary with `NOLOCK`, a read replica, or a pre-computed summary?

<details><summary>Answer</summary>

The summary, with the replica for heavier one-off reports. `NOLOCK` can count rows twice or miss them. That is a bad thing to show someone about their money.

</details>

6. Your scorecard shows three tipping points. What next?

<details><summary>Answer</summary>

Make modules inside the monolith: one owner module for each table, calls between modules only through public interfaces, and the build checks the boundaries.

</details>

## Key takeaways

1. **Start with a monolith.** At the start you do not know your boundaries. A monolith lets you learn them cheaply. Fowler's "MonolithFirst" exists for a reason.
2. **Monolith is a way to deploy, not an excuse for bad design.** Sort code by business feature from the first day. Treat shortcuts between features as a warning sign.
3. **Everything shared means everything fails together.** One process, one pool and one database let a small feature stop the whole site. Timeouts, read replicas and background jobs make the blast radius smaller.
4. **Know your database.** Azure SQL has RCSI on by default, but code can turn that protection off, as Friday's serializable `TransactionScope` did. Always state the isolation level.
5. **A monolith scales further than you think.** Run more web servers and add read replicas. Cache data that is read a lot, use a CDN and move slow work to the background.
6. **Build it the Azure way from the first day:** managed identity, not passwords. Bicep, not portal clicks. Application Insights from the first deploy. Two instances with health checks and Always On.
7. **Decide with proof.** Use the tipping-point scorecard. Fix specific problems while you have 0–2 tipping points; make modules at 3–4; start moving parts out at 5 or more.

## What happens next

The fixes work. The earnings report is immediate, checkout never waits for it again, and the next three Fridays are quiet. SwiftBite grows faster than anyone planned.

**Year 1.** Half a million users. Forty engineers in six teams. Anita joined last month as Head of Engineering. Today she asks to see the codebase. Amit shows her the `Orders` table.

"Who owns this table?" Anita asks.

Amit counts on one hand. Then on the other hand. "Ordering. Delivery. Promotions. Payments. Partner reports. The rider app API. And, er, the marketing data export."

"And the build?"

"Fifty minutes. On a good day."

Anita nods slowly. "And last Tuesday's outage?"

"A bug in a new Promotions offer," Amit says quietly. "It took down checkout for 38 minutes."

You open the tipping-point scorecard. You count **six** tipping points.

It is time to break up the monolith. But **how** you break it decides the result. SwiftBite may get faster. Or it may only get a bigger, more expensive mess, spread across a network.

**Next:** [Chapter 2 · Breaking the monolith](#services-breaking-monolith)

## Next steps

- [Chapter 2 · Breaking the monolith](#services-breaking-monolith)
- [Chapter 3 · Who owns the data](#services-data)
- [Chapter 4 · Observability and correlation IDs](#services-observability)

## Sources

- Martin Fowler, "MonolithFirst" (martinfowler.com/bliki/MonolithFirst.html).
- Brian Foote and Joseph Yoder, "Big Ball of Mud" (1997, PLoP conference paper).
- Sam Newman, *Monolith to Microservices* (O'Reilly).
- Microsoft Learn: "Azure App Service overview", "Configure an App Service app" (Always On, health check, ARR affinity) and "Scale up an app in Azure App Service". Also "Get started with autoscale in Azure".
- Microsoft Learn: "Use read-only replicas to offload read-only query workloads" (Azure SQL read scale-out), "Active geo-replication".
- Microsoft Learn: "Transaction locking and row versioning guide" (SQL Server and Azure SQL; RCSI behaviour).
- Microsoft Learn (.NET API docs): `TransactionScope` and `TransactionOptions` (the default isolation level is Serializable).
- Microsoft Learn: "Connect to Azure SQL with Microsoft Entra authentication and SqlClient" and "Tutorial: connect to SQL Database from App Service using a managed identity".
- Microsoft Learn: "Bicep documentation" and the `Microsoft.Web/sites`, `Microsoft.Sql/servers` resource references.
- Microsoft Learn: "Health checks in ASP.NET Core", "Request timeouts middleware in ASP.NET Core", "Background tasks with hosted services in ASP.NET Core".
