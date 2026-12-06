---
title: Chapter 5 · CQRS, separating reads from writes
track: Architecture Patterns on Azure
date: 2026-12-06
summary: How MelaPass kept bookings correct while the event page took 50,000 views a minute, by splitting reads from writes with CQRS, a read model in Cosmos DB and Azure Managed Redis, and events that keep it up to date.
---

## In short

Most apps read far more than they write. During a ticket drop, MelaPass reads about eighty times more than it writes: thousands of fans keep refreshing the event page, and only a small share of them actually book. **CQRS** (Command Query Responsibility Segregation) is the plain idea of handling those two jobs separately. **Commands** change things ("hold seat F12 for me") and must be correct. **Queries** only look at things ("how many seats are left in Block F?") and must be fast. You can start small, with two separate code models over one database, and only later move the reads to their own store. The price is that the read side can be a second or two behind the truth, so you must design for slightly stale reads.

**You will learn:**

- what a command and a query are, with a restaurant you already know;
- **simple CQRS** (one database, two models) and **full CQRS** (separate stores), and when to move from one to the other;
- how MelaPass keeps a read model in **Azure Cosmos DB** (container `event-page-view`) and **Azure Managed Redis** fresh from events, using the **Cosmos DB change feed** or **Service Bus**;
- what a **stale read** is, in plain words, and why it does not break bookings;
- a short projector in C# on .NET 10 that turns seat events into a ready-to-serve page;
- when CQRS is overkill, and the beginner mistakes to avoid.

## The MelaPass moment

It is **month 15**. MelaPass now runs as services on **Azure Container Apps** (Chapter 2), events flow through a **Service Bus** topic (Chapter 3), and spiky jobs run on **Azure Functions** (Chapter 4). Things feel calm. Then the **Monsoon Beats** concert tour announces an extra London date.

At 09:58 you are standing behind **Rajendra Vaidya**, the on-call engineer, looking at his dashboard. **Milind Dabholkar**, the product manager, has promised the promoter a smooth sale. At 10:00 the sale opens.

By 10:01 the event page is taking **50,000 views a minute**. That is about 830 page loads every second. Fans are not booking yet. They are looking: which blocks are left, what the prices are, whether the "selling fast" badge has appeared. Every refresh asks the same questions again.

Each page load makes two calls. It asks `catalogue-api` for the event details (title, times, prices), which is cheap. Then it asks `booking-api` for seat availability. Since [Chapter 3](#arch-event-driven), `booking-api`'s projector has kept a **seat map view** up to date: a table in `sqldb-booking` with one row per seat, right next to the orders. The availability call runs **five SQL queries** against it. One of them counts the free seats in every block of a 20,000-seat arena. That is roughly **250,000 queries a minute**, all landing on the database that also stores every paid order.

By 10:03 the database CPU is pinned at 100%. Seat holds still work, because they are appends to the seat ledger in Cosmos DB, not SQL. But saving a paid order in `sqldb-booking`, which normally takes 0.3 seconds, now takes 9 seconds at the slowest end, and some fans see "Something went wrong" straight after paying. The projector that keeps the seat map view current falls behind too, so the page shows older and older numbers. Rajendra scales the database up a tier. It helps for four minutes, and then the queue of page loads catches up again.

No seat is sold twice: the seat ledger's append rule still holds. But the sale is slow and frustrating, and about 1,900 fans give up at the payment page. **Ujwala Sabnis**, the CEO, sees the number the next morning.

At the review, **Ganesh Mirajkar**, the lead developer, looks unhappy. He wrote the availability queries in month 12.

"That query was right," **Sudhir Karnik**, the principal architect, says straight away. "It was built for a few hundred views an hour, and it did that job for months. Nobody asked it to survive 50,000 views a minute. The system let it be on the same path as the bookings. That's a design gap, not a person's mistake."

**Pournima Lele**, the junior developer, asks the question everyone is thinking. "Why not just buy a much bigger database for drop days?"

"You can," Sudhir says. "Rajendra did, and it bought four minutes. But think about what the database was doing. It was recounting the same 20,000 seats hundreds of times a second to answer a question whose answer changes a few times a second. You'd be paying the database that guards every paid order to work as a noticeboard. And you'd pay for that big size all month, even on a quiet Tuesday."

He draws two boxes on the whiteboard. "Bookings and browsing are different jobs. Bookings need to be correct, one at a time. Browsing needs to be fast, for thousands at once, and it's fine if it's a second old. Let's give each job its own path. That's CQRS."

Milind has one question: "Can we do it before the second Monsoon Beats date? That's six weeks away."

"We'll do it in two steps," Sudhir says. "This week, a small step in the code that costs nothing. Then, before the next drop, a proper read side that never touches the booking database."

Here is the picture before and after.

```mermaid
flowchart LR
  subgraph before["Before: one path for everything"]
    f1["Fans browsing<br/>and booking"] --> c1["booking-api<br/>availability and orders"]
    c1 --> s1["Azure SQL Database<br/>sqldb-booking"]
  end
  subgraph after["After: two paths"]
    f2["Fans browsing"] --> c2["booking-api<br/>query endpoints"]
    c2 --> r2["Azure Managed Redis"]
    r2 --> k2["Azure Cosmos DB<br/>event-page-view"]
    f3["Fans booking"] --> b3["booking-api<br/>command endpoints"]
    b3 --> s3["Azure SQL Database<br/>sqldb-booking"]
    b3 --> e3["Azure Cosmos DB<br/>seat-events"]
    e3 -->|"change feed"| k2
  end
```

On the left, browsing and booking share one road and one database, so a crowd of browsers slows down every paid order. On the right, `booking-api` has two kinds of endpoint. Its query endpoints read a ready-made answer from Redis and Cosmos DB. Its command endpoints write seat events to the ledger and orders to Azure SQL. Seat events flow through the change feed to the read side, so the page keeps up, and no browsing request ever touches Azure SQL.

> **In plain English:** stop asking the booking database to answer every "how many are left?" question. Write the answer down somewhere cheap and fast, and update it whenever a seat changes.

## The Simple Concept

Think about a busy curry house on a Friday night.

At the **order window**, one careful person takes each order. They check the kitchen really has the dish, take the money and write the ticket. They can only serve one customer at a time, and they must never sell the last lamb curry twice.

On the wall by the door hangs a **specials board**. Dozens of people read it at once: what's on tonight, what it costs, what has sold out. Nobody queues to read it. A waiter updates the chalk marks whenever the kitchen calls out "lamb curry is gone".

Now imagine there were no board. Every person who just wants to look would have to queue at the order window and ask, "What do you have and how much is it?" The careful person would spend the whole night answering questions instead of taking orders. That is exactly what happened to `sqldb-booking` at 10:01.

Two more details make the analogy complete:

- The board can be **a few seconds behind**. It might still show "2 lamb curries left" just after the last one sold. That is fine, because the order window checks again before taking money. The board is for looking; the window is for deciding.
- The board is **shaped for readers**. It doesn't list the recipe, the supplier or the stock in grams. It shows exactly what a diner needs, in the order they read it.

Here is how the restaurant maps to MelaPass:

| In the restaurant | In MelaPass |
|---|---|
| The order window, with one careful person | The **write side**: `booking-api`'s command endpoints, handling **commands** such as "hold seat F12" |
| The kitchen's stock book | The **write model**: the seat ledger `seat-events` and the orders in Azure SQL `sqldb-booking` |
| "Lamb curry is gone!" shouted from the kitchen | An **event** such as `SeatSold` or `SeatReleased` |
| The waiter who updates the chalk marks | The **projector**, a small function that reads events and updates the read model |
| The specials board on the wall | The **read model**: a ready-made document in Cosmos DB `event-page-view` |
| A photo of the board on everyone's phone | The **cache** copy in Azure Managed Redis |
| Diners reading the board | **Queries**: fans loading the event page, answered by `booking-api`'s query endpoints |
| The board being a few seconds behind | A **stale read**, which is normal and safe here |

Let's pin down the words.

- A **command** is a request to change something. It has a name in the imperative: `HoldSeat`, `PlaceOrder`, `RequestRefund`. It can be refused ("that seat is gone"). It returns little more than "done" or "no, because...".
- A **query** asks a question and changes nothing. "Show me the event page." "How many seats are left in Block F?" Asking twice gives the same answer and harms nothing.
- A **model** is the shape of the data and the code that works on it. CQRS says the shape that is best for checking rules is rarely the shape that is best for showing a page.
- The **write model** is shaped for rules: the seat ledger's append rule, orders, transactions.
- The **read model** is shaped for screens: one document per event page, already joined, already counted, ready to send.
- A **projection** (or projector) is the code that turns changes on the write side into updates on the read side. It "projects" the facts onto the board.

> **Aha!** CQRS is not a product or a framework. It is one decision: "the code and data that change things are separate from the code and data that show things." Everything else is detail about how far apart you put them.

There are two sizes of CQRS, and you should know both.

| | **Simple CQRS** | **Full CQRS** |
|---|---|---|
| Databases | One database | A write store and one or more read stores |
| What is split | The code: command handlers and query handlers are separate classes, with separate models | The code **and** the data |
| How reads stay current | They read the same tables, so they are always current | Events or a change feed update the read store, a moment later |
| Stale reads | None | Yes, usually under a few seconds |
| Effort | Small: a refactor | Larger: new store, projector, monitoring |
| MelaPass | The quick step in week one | The real fix before the next drop |

Most teams should start with **simple CQRS** and move to **full CQRS** only for the screens that need it. MelaPass did exactly that, and only the event page and the "what's on" listing went fully separate. The rest of the app stayed simple.

> **Interview tip:** when asked "what is CQRS?", give the one-line answer first ("separate the model that changes data from the model that reads it"), then say there are two levels, one database or separate stores, and that you'd start with the first. Interviewers listen for whether you know CQRS does **not** require event sourcing or a second database.

## How It Works (The Flow)

MelaPass took the two steps Sudhir promised. Step one, simple CQRS, went live in the first week. Step two, full CQRS, went live before the second Monsoon Beats date. Walk through both, because you will meet both in real jobs.

### Step one: simple CQRS, same stores

In the first week, Ganesh and Pournima changed only code and one table. Nothing new was deployed in Azure.

1. They split `booking-api` into **command handlers** (`HoldSeat`, `PlaceOrder`, `ReleaseSeat`) and **query handlers** (`GetAvailability`). The two never share a class. Command handlers load everything they need and check every rule. Query handlers use Entity Framework Core's `AsNoTracking()` and select straight into a small response object, so EF Core does no change tracking for reads.
2. They added a small **`BlockSummary`** table in `sqldb-booking`: one row per block per event, holding "seats free". The projector from Chapter 3 already updates the seat map view for every seat event. Now it updates the block's summary row **in the same SQL transaction**, so the summary can never disagree with the seat rows.
3. The availability query now reads 12 summary rows instead of counting 20,000 seats. It went from five queries to one.

```text
             +--------------------------+
             |       booking-api        |
             |                          |
 commands    |  +---------+ +---------+ |    queries
 ----------> |  | Command | | Query   | | <----------
             |  | handlers| | handlers| |
             |  +----+----+ +----+----+ |
             +-------|-----------|------+
              writes |           | reads 12 rows
                     v           v
      +-------------+   +----------------------+
      | seat-events |   | Azure SQL            |
      | (Cosmos DB) |   | sqldb-booking:       |
      +-------------+   | orders, seat map,    |
                        | [BlockSummary]       |
                        +----------------------+
```

The diagram shows one service with the code split down the middle. Commands go through the command handlers, which append seat events to the ledger and save orders in Azure SQL. Queries go through the query handlers, which only read the small `BlockSummary` table. The two sides still meet in the same database, `sqldb-booking`, because the orders and the summary live side by side.

In a load-test rehearsal the database CPU dropped from 100% to about 60% at the same traffic. That is a real win for a week's work, and it is why simple CQRS is always the first step.

But it was not enough. Milind's marketing plan for the second date was bigger, and 60% at today's traffic meant 100% again at tomorrow's. Browsing and paid orders still shared one CPU, one memory and one transaction log. Azure SQL Database keeps row versions by default (read committed snapshot isolation is on), so readers don't block writers with locks. They still compete for the same machine, though.

> **Watch out!** A tempting middle step is a **read-only copy** of the same database, such as a Hyperscale named replica in Azure SQL Database (up to 30 per primary). It moves read CPU off the primary, which helps. It does **not** change the shape of the data, so you still run joins and counts for every page view. It is a good fit for reports, less so for a page hit 830 times a second.

### Step two: full CQRS, separate stores

For the second date, the event page got its own store, shaped exactly like the page. Here is a seat hold and a page view, step by step. The numbers match the diagram below.

1. **Fan A taps "Hold F12".** The app sends the command to `booking-api`'s command endpoint.
2. **`booking-api` appends `SeatHeld`** to Block F's stream in the seat ledger, the Cosmos DB container `seat-events` from [Chapter 3](#arch-event-driven). The append rule decides who gets the seat: if someone else wrote the next line first, Fan A is told the truth. The event carries the event ID, the block, the new "seats free" count (3) and a **sequence number** that only ever goes up within the block.
3. **When Fan A pays**, `booking-api` saves the order in `sqldb-booking` and appends `SeatSold`. The event page never reads the orders table.
4. **The Cosmos DB change feed** notices each new seat event. The change feed is a running list of every insert and update in a container, in order within each partition. An Azure Function called the **projector** is woken up with a batch of new seat events.
5. **The projector updates the read model**, one small JSON document per event in the container `event-page-view`. It sets "Block F: 3 free" and the new sequence number. It ignores any event older than what the document already holds.
6. **The projector refreshes the cache.** It writes the updated document into **Azure Managed Redis** (`redis-melapass-prod-uks`) under the key `event-page:{eventId}`, with a 30-second expiry as a safety net.
7. **Fan B loads the event page.** The app calls `booking-api`'s query endpoint, `GET /events/{id}/availability`, which reads `event-page:{eventId}` from Redis. Almost every request ends here, in a few milliseconds, and never touches a database.
8. **On a cache miss**, the query endpoint does a single **point read** from `event-page-view` (by ID and partition key, the cheapest read Cosmos DB has) and puts the result back in Redis.

```text
  WRITE SIDE                     READ SIDE

 +-------+ (1)HoldSeat       +-------+ (7)GET availability
 | Fan A |------+            | Fan B |------+
 +-------+      v            +-------+      v
     +-----------------+        +-----------------+
     | booking-api     |        | booking-api     |
     | commands        |        | queries         |
     +-----------------+        +-----------------+
       (2)|        |(3)            (7)|      |(8)
          v        v                  v      |
 +-----------+ +-----------+     +-------+   |
 |seat-events| | Azure SQL |     | Redis |   |
 | Cosmos DB | | orders    |     +-------+   |
 +-----------+ +-----------+         ^       v
       |(4) change feed              |(6) +-------+
       v                             |    |event- |
 +-----------+       (5)             |    |page-  |
 | projector |-----------------------+--->|view   |
 +-----------+                            +-------+
```

Read the left half from the top: Fan A's command reaches `booking-api` (1), which appends a seat event to the ledger (2) and, after payment, saves the order in Azure SQL (3). Then follow the event down: the change feed wakes the projector (4), which updates the `event-page-view` document (5) and the Redis copy (6). The right half is the read path: Fan B's request reaches `booking-api`'s query endpoint, which answers from Redis (7) and falls back to `event-page-view` only on a miss (8). Notice that nothing on the right touches Azure SQL or the seat ledger.

The event details on the page (title, start time, prices) still come from `catalogue-api`, which changes rarely and caches well. The app makes that call in parallel with the availability call. [Chapter 6](#arch-gateway-bff) moves that combining into a backend-for-frontend.

Here is what one read-model document looks like. It is shaped for the page, not for the rules:

```json
{
  "id": "monsoon-beats-london-d2",
  "eventId": "monsoon-beats-london-d2",
  "blocks": {
    "A": { "free": 120, "seq": 412 },
    "F": { "free": 3, "seq": 1288 }
  },
  "badge": "selling-fast"
}
```

Everything the availability panel needs is already counted. `booking-api` returns it almost as it is. The `seq` values let the projector ignore old or repeated events.

> **Aha!** Here, CQRS lives **inside one service**. `booking-api` owns the commands, the seat ledger, the projector, the read model and the query endpoints. Seat events stay private to booking, as Chapter 3 insisted. The query endpoints run in the same container app, but they only touch Redis and Cosmos DB, so a crowd of browsers can't slow down a paid order. If read traffic ever crowds out the commands, the query endpoints can move into their own container app without changing the read model.

### Two ways to carry the news: change feed or Service Bus

The read side must hear about every change. MelaPass had two good options.

| | **Cosmos DB change feed** | **Service Bus topic** |
|---|---|---|
| What it is | A built-in, ordered list of changes to a Cosmos DB container | A message broker: the write side publishes, subscribers receive |
| Works when the write store is | Cosmos DB | Anything, including Azure SQL |
| Who publishes | Nobody: Cosmos DB records every change for you | The write side must send the message |
| Ordering | In order within one partition key | In order only with sessions; otherwise roughly in order |
| Default mode | "Latest version": you see the newest version of each changed item, not deletes | Each message delivered at least once to each subscription |
| Easiest consumer | An Azure Functions Cosmos DB trigger | An Azure Functions Service Bus trigger |
| Who may read it | Only the owning service, because it exposes private data | Any service that subscribes to a public event |
| MelaPass uses it for | The event page read model, because seat events already land in `seat-events` | `OrderPlaced` fan-out to tickets, email, loyalty and analytics (Chapter 3) |

MelaPass reads seat events from the **change feed**, because they already live in `seat-events` and the read model belongs to the same service. If another service, such as `catalogue-api`, had owned the event page, it would subscribe to a public event on Service Bus instead, because it must never read booking's ledger. Either works. Pick **one** source for each field on the page, or two sources will fight over the same number.

> **In plain English:** the change feed is Cosmos DB telling you "here's what changed". Service Bus is your own code telling everyone "here's what changed". Use the one that's already there, and that you're allowed to read.

### Stale reads, in plain words

A **stale read** means you looked at something a moment before it was updated. You see the old answer, briefly.

You already live with stale reads. The departure board at a railway station says "on time" for a few seconds after the driver radios in a delay. Your banking app shows yesterday's balance until a payment clears. Nobody calls those bugs, because the board and the app are for **looking**. The decision (boarding, paying) is checked somewhere that is always current.

In MelaPass the gap between a seat being held and the page showing it is usually **under two seconds**, and the system is built so a stale page can't cause a wrong booking:

```mermaid
sequenceDiagram
  participant A as Fan A
  participant B as Fan B
  participant BK as booking-api
  participant PJ as projector
  participant RM as event-page-view
  A->>BK: HoldSeat F12
  BK-->>A: Held, pay within 10 minutes
  B->>BK: GET availability
  BK-->>B: Block F has 4 free, old copy
  BK->>PJ: SeatHeld via change feed
  PJ->>RM: Block F now has 3 free
  B->>BK: HoldSeat F12
  BK-->>B: Sorry, just taken. F13 and F14 are free
```

Fan A holds F12. A moment later Fan B loads a page that still shows the old count, because the projector hasn't caught up. When Fan B tries F12, the **command side** checks the seat ledger and says no, with a helpful alternative. Fan B loses a second, not money. The stale read was annoying, never dangerous.

The same idea as a timeline:

```text
 time -->   10:02:01.0    10:02:01.6    10:02:02.4
               |             |             |
 ledger:    F12 held -------------------------->
 page view: "F12 free" ..stale..   "F12 held"
               |             |             |
            event         Fan B         projector
            appended      looks         catches up
```

The top line is the truth in the seat ledger, which changes the instant the event is appended. The second line is what the page shows, which lags by about a second and a half. Fan B looked inside that gap.

Three rules keep stale reads harmless:

- **Decide on the write side.** Every command re-checks the truth. Never let the read model approve a booking.
- **Show honest wording.** "Fewer than 10 left" ages better than "3 left". MelaPass shows bands, not exact numbers, once a block drops below 50.
- **Read your own writes from the write side.** After you book, your "My tickets" screen reads your orders from `sqldb-booking`, not from the read model. You never see your own booking disappear. (Some teams instead update the screen straight away in the app and let the read model catch up.)

> **Interview tip:** say "eventual consistency" and then explain it in one breath: "the read side will match the write side shortly, usually within a second or two, and every decision that matters is checked on the write side." That second half is what interviewers are waiting for.

### When things go wrong

**The projector stops.** One evening a bad deploy makes the projector throw on every batch. The availability panel freezes at its old numbers. Bookings carry on perfectly, because they never touch the read side. Rajendra's alert fires when the change feed lag (how far the projector is behind) passes 30 seconds. He rolls back, and the projector carries on from its last saved position, which the Functions trigger stores in a small **lease** container. It catches up in under a minute with no data lost. That is the beauty of a change feed: progress is saved, so a stopped reader resumes rather than restarts.

**Redis is unavailable.** The query endpoint falls back to point reads on `event-page-view`. Pages get a little slower and Cosmos DB does more work, but they still load. To stop a flood of fallback reads, `booking-api` also keeps a one-second copy in its own memory. [Chapter 7](#arch-resilience) adds a circuit breaker around this call.

**An event arrives twice, or late.** The change feed and Service Bus both deliver **at least once**, so the projector will sometimes see the same event twice, or an older event after a newer one. The projector is **idempotent**: doing the same update twice has the same effect as doing it once, like pressing a lift button twice. It achieves this with the `seq` number. It only writes a block's count if the event's sequence is newer than the one stored.

**The read model is wrong.** A bug in a new projector version writes bad counts for an hour. The seat ledger is fine, because the read model is only a copy. Pournima fixes the projector, builds a fresh copy of `event-page-view` by reading the change feed from the beginning with a new lease, waits for it to catch up and switches the query endpoint across. This is the same replay you saw in Chapter 3.

> **Watch out!** A read model is a copy. Any copy can drift. Always have a way to **rebuild** it from the source of truth, and test that rebuild before you need it.

## The Microsoft / Azure Stack

Every box in the flow maps to one Azure service. Most of them MelaPass already had. CQRS added one container, one function and a cache.

| Component in the flow | Azure service | Why this one | A reasonable alternative |
|---|---|---|---|
| Write API (`booking-api`) | **Azure Container Apps** in `cae-melapass-prod-uks` | Already running there since Chapter 2; scales on HTTP traffic | Azure Kubernetes Service, if you later need full Kubernetes control |
| Write model for seats | **Azure Cosmos DB** container `seat-events` in `cosmos-melapass-prod-uks` | The seat ledger from Chapter 3: the source of truth for seats, where unique item IDs stop double sales; its change feed is built in | A SQL table with a unique (stream, sequence) index, publishing to an **Azure Service Bus** topic |
| Write model for orders | **Azure SQL Database** `sqldb-booking` on `sql-melapass-prod-uks` | Orders, payment references and idempotency keys, with transactions | Azure Database for PostgreSQL flexible server |
| Projector | **Azure Functions** (Flex Consumption) with a Cosmos DB trigger | Wakes up only when there are changes; saves its place in a lease container; cheap at low volume | A `BackgroundService` in a container app using the change feed processor library |
| Read model | **Azure Cosmos DB** container `event-page-view` | Point reads by ID stay fast at any traffic; JSON documents can match the page exactly | A read table in a separate Azure SQL database |
| Cache | **Azure Managed Redis** `redis-melapass-prod-uks` | Memory-speed reads for the hottest pages; takes almost all the drop traffic | Azure Front Door caching for fully public pages; an in-memory cache in the app |
| Read API | `booking-api`'s **query endpoints**, on Azure Container Apps | Same service that owns the data; they touch only Redis and Cosmos DB | A separate query container app, if reads ever crowd out commands |
| Event details | `catalogue-api` on Azure Container Apps | Title, times and prices change rarely and cache well | Kept in the read model, if one team owned both |
| Identity | **Microsoft Entra ID** managed identities | No keys in code: the app proves who it is to Cosmos DB, Redis and SQL | Keys in **Key Vault** `kv-melapass-prod-uks` (only if a service can't use Entra) |
| Monitoring | **Application Insights** `appi-melapass-prod-uks` and **Log Analytics** `log-melapass-prod-uks` | Traces the command, the projector and the page read; alerts on projector lag | Azure Monitor dashboards on top of the same data |

A few notes for beginners:

- **Why Cosmos DB for the read model?** A **point read** (fetch one document by its ID and partition key) is the cheapest and fastest operation Cosmos DB has, and the event page is exactly one document. The partition key is `/eventId`, so each event's page lives in its own logical partition. A logical partition can hold up to 20 GB and effectively 10,000 RU/s (request units per second, the Cosmos DB measure of work). One event page is a few kilobytes, so size is no problem. The throughput limit is one reason Redis sits in front: Redis takes the crowd, and Cosmos DB only sees the misses.
- **Why Azure Managed Redis and not Azure Cache for Redis?** Azure Cache for Redis is retiring. Basic, Standard and Premium retire on 30 September 2028, and Enterprise tiers on 31 March 2027. Every new design should use **Azure Managed Redis**. Its in-memory tiers are Memory Optimized, Balanced and Compute Optimized, which differ in how much memory you get for each vCPU. MelaPass picked **Balanced**, a sensible middle for a small, very busy cache.
- **Which consistency level?** Cosmos DB offers five, from strongest to weakest: Strong, Bounded staleness, Session (the default), Consistent prefix and Eventual. The read model is already a second behind by design, so the default **Session** level is fine. Paying for Strong here would buy nothing.
- **Why a function for the projector?** On Flex Consumption, non-HTTP triggers such as the Cosmos DB trigger scale on their own, separate from the HTTP functions in the same app (check the current docs for per-function scaling). MelaPass hosts the projector as the function `ProjectEventPage` in `func-melapass-tickets-prod-uks`, next to the ticket-PDF and refund functions from [Chapter 4](#arch-serverless). The booking team owns it: it is part of the booking service, which is why it may read the private seat ledger. The seat map projector from Chapter 3 stays inside `booking-api`. Flex Consumption is the plan to pick: it is GA and Linux-only, and Linux Consumption gets no new features and retires after 30 September 2028.

Here is the whole read and write picture with Azure product names:

```mermaid
flowchart LR
  fans["Fans on web and mobile"]
  subgraph cae["Azure Container Apps: cae-melapass-prod-uks"]
    book["booking-api<br/>commands"]
    qry["booking-api<br/>queries"]
    cat["catalogue-api<br/>event details"]
  end
  sql["Azure SQL Database<br/>sqldb-booking"]
  seat["Azure Cosmos DB<br/>seat-events"]
  func["Azure Functions<br/>ProjectEventPage"]
  view["Azure Cosmos DB<br/>event-page-view"]
  redis["Azure Managed Redis<br/>redis-melapass-prod-uks"]
  entra["Microsoft Entra ID<br/>managed identities"]
  appi["Application Insights<br/>appi-melapass-prod-uks"]
  fans -->|"HoldSeat"| book
  fans -->|"GET availability"| qry
  fans -->|"GET details"| cat
  book -->|"orders"| sql
  book -->|"SeatHeld, SeatSold"| seat
  seat -->|"change feed"| func
  func --> view
  func --> redis
  qry --> redis
  qry -->|"only on a miss"| view
  entra -.-> cae
  cae -.-> appi
```

The write side is `booking-api`'s command endpoints: they append seat events to the ledger and save orders in Azure SQL. The change feed carries the seat events to the projector, which keeps the read model and the cache current. The read side is `booking-api`'s query endpoints, which talk only to Redis and, on a miss, to `event-page-view`. `catalogue-api` serves the event details alongside. Managed identities from Microsoft Entra ID let every app reach its data without a single secret, and everything reports to Application Insights.

### Build it: the read-model container

The read model needs one new Cosmos DB container. This `az` CLI command creates it with `/eventId` as the partition key:

```bash
# Create the read-model container in the existing account and database.
az cosmosdb sql container create \
  --resource-group rg-melapass-prod-uks \
  --account-name cosmos-melapass-prod-uks \
  --database-name melapass \
  --name event-page-view \
  --partition-key-path /eventId
```

### Build it: the projector

This is the heart of full CQRS: a function that reads seat events from the change feed and updates the page. It is C# on .NET 10, Azure Functions isolated worker model. Shape only: check the current docs for exact attribute and option names.

```csharp
using Microsoft.Azure.Cosmos;
using Microsoft.Azure.Functions.Worker;
using StackExchange.Redis;

// The fields we need from Chapter 3's SeatEvent (Type is "Snapshot" for snapshot docs).
public record SeatEvent(string id, string Type, string EventId, string Block, int Free, long Seq);

public class ProjectEventPage(CosmosClient cosmos, IConnectionMultiplexer redis)
{
    [Function("ProjectEventPage")]
    public async Task Run(
        // (4) Runs for each new batch on the seat-events change feed.
        [CosmosDBTrigger("melapass", "seat-events", Connection = "Cosmos",
            LeaseContainerName = "leases")] IReadOnlyList<SeatEvent> batch)
    {
        var view = cosmos.GetContainer("melapass", "event-page-view");
        // Skip snapshot documents, then keep only the newest event for each block.
        var newest = batch.Where(x => x.Type != "Snapshot")
            .GroupBy(x => (x.EventId, x.Block)).Select(g => g.MaxBy(x => x.Seq)!);
        foreach (var e in newest)
        {
            // (5) Patch one block, but only if this event is newer than what is stored.
            var ops = new[] { PatchOperation.Set($"/blocks/{e.Block}", new { free = e.Free, seq = e.Seq }) };
            var onlyIfNewer = new PatchItemRequestOptions
                { FilterPredicate = $"FROM c WHERE c.blocks.{e.Block}.seq < {e.Seq}" };
            try
            {
                var page = await view.PatchItemAsync<object>(e.EventId, new PartitionKey(e.EventId), ops, onlyIfNewer);
                // (6) Refresh the Redis copy; it expires after 30 seconds as a safety net.
                await redis.GetDatabase().StringSetAsync($"event-page:{e.EventId}", page.Resource.ToString(), TimeSpan.FromSeconds(30));
            }
            catch (CosmosException ex) when ((int)ex.StatusCode == 412) { /* older or repeated event: skip */ }
        }
    }
}
```

What each part does:

- The **trigger** hands the function a batch of new seat events. The `leases` container records how far it has read, so after a restart it carries on where it stopped. The `Connection = "Cosmos"` setting points at app settings that use the function's **managed identity**, not a key (for example `Cosmos__accountEndpoint`; check the current docs for the exact setting name).
- **Skipping snapshots** matters because Chapter 3 keeps one snapshot document per block in the same partition, refreshed every 200 events. A snapshot is a shortcut for `booking-api`, not news, so the projector ignores it.
- **Grouping by block** means 40 events for Block F in one batch become one write. During a drop that cuts the number of writes a lot.
- The **filter predicate** makes the patch conditional. If the stored `seq` is already newer, Cosmos DB refuses with status 412 (precondition failed) and the function simply skips it. This is what makes the projector idempotent.
- The **Redis write** puts the whole updated page in the cache, so readers never all miss at once after an update.

The `CosmosClient` and Redis connection are registered once in `Program.cs` with `DefaultAzureCredential`, so the same code works on your laptop (your own sign-in) and in Azure (the managed identity). For Redis, the `Microsoft.Azure.StackExchangeRedis` package adds Entra sign-in to the normal StackExchange.Redis client (shape only: check the current docs). The read-model document itself is created by `booking-api`, with every block at `seq` 0, when an event goes on sale.

> **Try this yourself:** run the projector locally against the Cosmos DB emulator, insert two `SeatEvent` items for the same block with `Seq` 5 and then `Seq` 3, and watch the second one get skipped. Then insert the `Seq` 5 event again. Nothing changes. You have just tested idempotency.

## Real-World Use Case

**The feature:** the event page for the second Monsoon Beats London date, and the "what's on" listing that links to it.

**The problem.** Six weeks earlier, 50,000 views a minute on the event page had pushed `sqldb-booking` to 100% CPU, slowed saving paid orders to 9 seconds and lost about 1,900 fans at the payment page. Milind expected the second date to be bigger.

**The choice.** In week one, Ganesh and Pournima shipped simple CQRS: separate command and query handlers in `booking-api` and the `BlockSummary` table. That took the database from 100% to about 60% in rehearsal and bought breathing room.

Over the next four weeks they built full CQRS for the event page only. Pournima wrote the projector, with Ganesh reviewing. Ganesh wrote `booking-api`'s new query endpoint, which reads Redis and never touches SQL. Rajendra added two alerts: change feed lag over 30 seconds, and the Redis hit rate falling below 95%. He also wrote a runbook page called "the event page looks frozen", with the first line in bold: **bookings are not affected; check the projector**.

Pournima asked a good question during the build. "Why do we need Cosmos DB and Redis? Isn't one enough?"

"Think of a shop," Sudhir said. "Redis is the shelf by the till: fast, but small, and you restock it. Cosmos DB is the stockroom: a bit further away, but it keeps everything and never forgets. If Redis restarts empty, the stockroom refills the shelf in seconds. If we only had Redis, a restart would send the whole crowd back to the booking database, which is exactly the problem we're solving."

**Rupali Gadre**, the mobile developer, checked one more thing. The phone app calls the same availability endpoint, plus `catalogue-api` for the event details. She noted that the phone now makes several calls to draw one screen and uses only about a third of what comes back, which became part of the story in [Chapter 6](#arch-gateway-bff).

They rehearsed with a load test at 70,000 views a minute and once stopped the projector on purpose for five minutes. The page froze, bookings carried on, and the projector caught up in 40 seconds after it was restarted.

**The outcome.** Illustrative numbers from the second date:

| Measure | First date (month 15) | Second date (with CQRS) |
|---|---|---|
| Peak event page views | 50,000 a minute | 62,000 a minute |
| Event page queries reaching `sqldb-booking` | about 250,000 a minute | 0 |
| `sqldb-booking` CPU at peak | 100% | about 35% |
| Saving a paid order (slowest 5%) | 9 seconds | 0.35 seconds |
| Availability call at `booking-api` (slowest 5%) | over 2 seconds | about 40 milliseconds |
| Redis hit rate | n/a | 99.6% |
| How far the page lagged (slowest 5%) | growing, as the projector fell behind | about 1.4 seconds |
| Fans lost at the payment page | about 1,900 | under 200 |
| Seats sold twice | 0 | 0 |

The last row matters most. Correctness never depended on the read side, before or after. CQRS gave the booking database back to bookings.

Ujwala's question was about cost. The team scaled `sqldb-booking` back down to its everyday size, because it no longer had to survive the page crowd. The new Redis cache and Cosmos DB container added to the monthly bill, but less than keeping the database oversized all month would have cost. "We stopped paying a bank vault to work as a noticeboard," Sudhir said.

**Elsewhere in the industry.** Most large online shops work this way: product pages and search results come from read-optimised stores and search indexes, while the checkout writes to a transactional database that checks stock and payment. Many banking apps do the same, showing your balance from a read copy while every payment is checked against the ledger itself.

## Trade-offs (Pros & Cons)

CQRS solved MelaPass's problem, but it is not free. Every benefit below has a matching cost.

| | Pros | Cons |
|---|---|---|
| **Performance and scale** | Reads scale on their own: add cache, add read stores, without touching the write side | You now run and pay for at least one extra store and a projector |
| **Correctness** | The write side stays small, strict and easy to reason about | The read side is **eventually consistent**: it can be a second or two behind |
| **Latency** | Pages come back in milliseconds from a pre-built document | Changes take a moment to appear; "read your own writes" needs extra care |
| **Cost** | The expensive transactional database can be sized for writes, not for crowds | Extra services cost money every month, even on quiet days; cheap at low volume, but not zero |
| **Complexity** | Each model is simpler on its own than one model doing both jobs | More moving parts: events, a projector, idempotency, rebuilds, two kinds of bug |
| **Team skills** | Read and write work can be owned and tuned separately | The team must understand events, at-least-once delivery and stale data |
| **Operations** | A broken read side does not stop bookings | New things to watch: projector lag, cache hit rate, drift between the models |
| **Flexibility** | You can add new read models (a search index, a report) from the same events without changing the write side | Changing the shape of a read model means rebuilding it from history |

**Use it when:**

- reads vastly outnumber writes, and the reads hurt the writes (MelaPass: about eighty page views per booking during a drop);
- the screen needs data joined or counted from many places, and doing that on every request is slow or expensive;
- the write side has rich rules that are getting tangled with display code;
- a second or two of staleness is fine for the reader, and every real decision is re-checked on the write side;
- you already publish events (Chapter 3) or use a store with a change feed, so the "news" is already flowing.

**Avoid it when:**

- the app is mostly simple create, read, update and delete (CRUD) screens with modest traffic;
- users must always see their change everywhere instantly, and you can't design around it;
- the team is small and new to events, and a cache or an index would fix the slowness;
- you can't yet monitor and rebuild a read model, because then a silent drift becomes a silent bug;
- you want it "because it's best practice". It is a fix for a specific pain, not a default.

### When CQRS is overkill

Most of MelaPass does **not** use full CQRS, and that is deliberate. A quick test, from Sudhir's whiteboard:

| Question | If "no" | If "yes" |
|---|---|---|
| Are reads at least ten times more frequent than writes on this screen? | Stop. Plain CRUD is fine. | Keep going. |
| Is the read slow or expensive even with a good index and a short cache? | Add the index or cache. Stop. | Keep going. |
| Do the reads hurt the writes, or need data from several services? | Try simple CQRS (one database, two models). | Keep going. |
| Can the reader live with a second or two of staleness? | Stay with simple CQRS, or a read-only replica. | Full CQRS is a good fit. |

Three MelaPass screens that failed the test:

- **The venue admin portal**, where venue staff edit gate times and parking notes. A few dozen users, a few hundred edits a week. Plain CRUD, one model.
- **Refund requests.** Rare, and the person asking wants to see their request straight away. Simple CQRS at most.
- **"My tickets".** Reads are frequent, but each fan reads only their own few tickets, and they must see a fresh purchase at once. A good index and reading from the write side does the job.

> **Watch out!** CQRS is often sold together with event sourcing. They are separate patterns. MelaPass's seat ledger is event-sourced (Chapter 3) and its event page uses CQRS, but you can have either without the other. Plenty of good CQRS systems keep a normal SQL write model.

**Rule of thumb:** split reads from writes in your code early, because it's cheap; split them into separate stores only for the few screens where reads are crushing writes, and only once you can monitor and rebuild the copy.

> 🔗 **Deep dive:** the strict boundaries of CQRS and the materialized view are in [Design Patterns: Pattern CQRS](#dp-cqrs-event-sourcing/h-pattern-cqrs) and [Pattern Materialized View](#dp-cqrs-event-sourcing/h-pattern-materialized-view); CQRS inside a microservices data design, with code, is in [Services: CQRS, explained simply](#services-data/h-cqrs-explained-simply).

## Common mistakes

1. **Starting with full CQRS everywhere.** A team splits every screen into its own store on day one, and spends months maintaining projectors for pages nobody visits. **Fix:** start with simple CQRS in code; move only the hot screens to separate stores, one at a time.
2. **Letting the read model make decisions.** The checkout reads "3 seats free" from the cache and sells without re-checking. **Fix:** every command re-checks the truth on the write side. The read model is for showing, never for deciding.
3. **A projector that isn't idempotent.** It adds 1 or subtracts 1 for each event, so a repeated event makes the count drift for ever. **Fix:** carry the new value (or a version number) in the event and only apply newer versions, as the MelaPass projector does with `seq`.
4. **No way to rebuild the read model.** The read store gets corrupted by a bug and nobody knows how to refill it. **Fix:** write the rebuild script on day one (replay the change feed from the start, or recompute from the write store into a fresh container) and rehearse it.
5. **Not watching projector lag.** The projector silently stops, and fans see a frozen page for an hour. **Fix:** alert on change feed lag and on the age of the newest event in the read model. Put "bookings are not affected" at the top of the runbook.
6. **Hiding staleness from the user's own actions.** A fan books, goes back to the event page and sees the seat still free, then panics and books again. **Fix:** read the user's own data from the write side, or update their screen straight away in the app.
7. **Two sources fighting over one field.** The projector reads both the change feed and a Service Bus subscription, and each overwrites the other's seat counts. **Fix:** one source of news per field, and one projector that owns each field.
8. **Treating the cache as the read model.** The team stores the page only in Redis. A restart empties it and the crowd hits the booking database again. **Fix:** keep a durable read store (Cosmos DB here) behind the cache, so a cold cache refills from the read store, not from the write side.

## Key takeaways

- **CQRS** means the model that changes data (commands) is separate from the model that shows data (queries).
- **Simple CQRS** splits the code over one database. It is cheap, has no stale reads and is always the first step.
- **Full CQRS** gives reads their own store, shaped like the screen, kept current by events. Use it for the few screens where reads crush writes.
- At MelaPass the write side is `booking-api`'s command endpoints: seats in the ledger `seat-events`, orders in Azure SQL `sqldb-booking`. The read model is the Cosmos DB container `event-page-view` with Azure Managed Redis in front.
- The **Cosmos DB change feed** or a **Service Bus** topic carries the news from write side to read side. Use whichever is already there, and only one per field.
- A **stale read** is seeing an answer a moment before it updates. It is safe as long as every decision is re-checked on the write side.
- The projector must be **idempotent**, because events can arrive twice or out of order.
- Always be able to **monitor** and **rebuild** a read model. A copy you can't rebuild is a liability.
- CQRS does not need event sourcing, and event sourcing does not need CQRS, though they work well together.
- Use Azure Managed Redis, not Azure Cache for Redis, in every new design.

## Check yourself

1. In one sentence, what is the difference between a command and a query?

<details><summary>Answer</summary>

A command asks the system to change something and can be refused (for example `HoldSeat`); a query only asks a question and changes nothing (for example "show me the event page").

</details>

2. What is the difference between simple CQRS and full CQRS, and which should you try first?

<details><summary>Answer</summary>

Simple CQRS separates command code and query code but keeps one database, so reads are always current. Full CQRS also gives reads their own store, updated by events, so reads can be slightly stale. Try simple CQRS first; move a screen to full CQRS only when reads still hurt writes.

</details>

3. A fan sees "Block F: 3 free", taps a seat, and is told it has just been sold. Is this a bug?

<details><summary>Answer</summary>

No. It is a stale read: the page was a moment behind the truth. The write side re-checked the seat and refused the hold, which is exactly the design. The fix is good wording ("just taken, here are nearby seats") and showing bands like "fewer than 10 left", not making the page strongly consistent.

</details>

4. The change feed delivers the same `SeatSold` event twice. How does the MelaPass projector stay correct?

<details><summary>Answer</summary>

Each event carries the new "seats free" value and a sequence number. The projector only writes a block if the event's sequence is newer than the stored one, using a conditional patch. The second copy has the same sequence, so Cosmos DB refuses it and the projector skips it. That makes the projector idempotent.

</details>

5. Why does MelaPass keep the read model in Cosmos DB as well as in Redis?

<details><summary>Answer</summary>

Redis is fast but is a cache: it can restart empty or evict keys. Cosmos DB is a durable read store that can refill Redis in seconds with cheap point reads. Without it, a cold cache would send the whole crowd back to the booking database, which is the problem CQRS was solving.

</details>

## Where to go deeper

- [Services: CQRS, explained simply](#services-data/h-cqrs-explained-simply): CQRS as part of "each service owns its data", with the query patterns that cross services.
- [Services: Code, CQRS on Azure, end to end](#services-data/h-code-cqrs-on-azure-end-to-end): a fuller C# walk-through of commands, events and a read model.
- [Design Patterns: Pattern CQRS](#dp-cqrs-event-sourcing/h-pattern-cqrs): the strict version, with the boundaries of the pattern and how it differs from its neighbours.
- [Design Patterns: Pattern Materialized View](#dp-cqrs-event-sourcing/h-pattern-materialized-view): the read-model idea on its own, without full CQRS.
- [Messaging: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay): how the change feed doubles as a reliable event publisher.
- [System Design: Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database): cache invalidation and its traps in depth.
- [System Design: The consistency spectrum](#sd-consistency/h-the-consistency-spectrum): strong, eventual and everything between, explained properly.
- [Azure Services: Azure Cosmos DB](#azs-databases/h-azure-cosmos-db) and [Azure Managed Redis](#azs-databases/h-azure-managed-redis): production settings for both stores.
- In this track: [Chapter 3](#arch-event-driven) for where seat events come from, [Chapter 6](#arch-gateway-bff) for how web and mobile get the page through a gateway, and [Chapter 8](#arch-data-workflow-patterns) for the outbox and cache-aside.

## Sources

- Azure Architecture Center, CQRS pattern: https://learn.microsoft.com/azure/architecture/patterns/cqrs
- Azure Architecture Center, Materialized View pattern: https://learn.microsoft.com/azure/architecture/patterns/materialized-view
- Azure Architecture Center, Cache-Aside pattern: https://learn.microsoft.com/azure/architecture/patterns/cache-aside
- Change feed in Azure Cosmos DB: https://learn.microsoft.com/azure/cosmos-db/change-feed
- Change feed modes in Azure Cosmos DB: https://learn.microsoft.com/azure/cosmos-db/nosql/change-feed-modes
- Change feed processor in Azure Cosmos DB: https://learn.microsoft.com/azure/cosmos-db/nosql/change-feed-processor
- Azure Cosmos DB trigger for Azure Functions: https://learn.microsoft.com/azure/azure-functions/functions-bindings-cosmosdb-v2-trigger
- Partial document update (patch) in Azure Cosmos DB: https://learn.microsoft.com/azure/cosmos-db/partial-document-update
- Partitioning and horizontal scaling in Azure Cosmos DB: https://learn.microsoft.com/azure/cosmos-db/partitioning-overview
- Consistency levels in Azure Cosmos DB: https://learn.microsoft.com/azure/cosmos-db/consistency-levels
- Azure Managed Redis overview: https://learn.microsoft.com/azure/redis/overview
- Azure Cache for Redis retirement FAQ: https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq
- Azure Functions hosting options: https://learn.microsoft.com/azure/azure-functions/functions-scale
- Hyperscale secondary replicas: https://learn.microsoft.com/azure/azure-sql/database/service-tier-hyperscale-replicas
- Optimized locking (and read committed snapshot isolation): https://learn.microsoft.com/sql/relational-databases/performance/optimized-locking
- .NET microservices guide, CQRS and DDD patterns: https://learn.microsoft.com/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/
