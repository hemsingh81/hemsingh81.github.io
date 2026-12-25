---
title: Chapter 5 · CQRS, separating reads from writes
track: Architecture Patterns on Azure
date: 2026-12-06
summary: How MelaPass kept bookings correct while the event page got 50,000 views a minute. It split reads from writes with CQRS, using a read model in Cosmos DB and Azure Managed Redis, kept up to date by events.
---

In one minute of a ticket sale, the MelaPass event page is opened 50,000 times. For every single booking, somebody looks about eighty times. After this page, you can say which of these two jobs needs care and which needs speed. And you can decide how old an answer on the screen may be.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between a command and a query.
- Compare simple CQRS with full CQRS.
- Describe how a read model is kept up to date.
- Explain why a stale read doesn't have to break a booking.
- Choose when CQRS is more than you need.

## In short

Most apps read much more than they write. A ticket drop is the moment a popular sale opens. During a drop, MelaPass reads about eighty times more than it writes. Thousands of fans keep refreshing the event page. Only a few of them actually book.

**CQRS** (Command Query Responsibility Segregation) is a simple idea: handle those two jobs separately.

- **Commands** change things ("hold seat F12 for me"). They must be correct.
- **Queries** only look at things ("how many seats are left in Block F?"). They must be fast.

You can start small: two separate sets of code over one database. Later, you can move the reads to their own store. The price is that the read side can be a second or two behind the truth. So your design must accept slightly old (stale) reads. For example, the page still says "4 free in Block F", and somebody took one of them a second ago.

## Words you need

| Word | Simple meaning |
|---|---|
| Command | A request to change something |
| Query | A question that changes nothing |
| Model | The shape of the data, plus the code that works on it |
| Read model | A ready-made copy of data, shaped for one screen |
| Projector | Code that reads events and updates the read model |
| Event | A record that something happened, such as `SeatSold` |
| Cache | A very fast, temporary copy of data |
| Stale read | Seeing an old answer, a moment before it updates |
| Change feed | A list of every change in a Cosmos DB container, in order |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Point read | Fetching one document directly by its ID |
| Partition | One slice of the data in Cosmos DB, grouped by a key |
| Lag | How far behind something is |

## The MelaPass moment

It is 10:03 on the day of a ticket drop. The room is very quiet and tense.

Suresh's left screen shows **database CPU, 100%**. The line stays flat at the top of the chart. His right screen shows the support inbox.

It is filling with the same message, written many ways: "It took my money and then said something went wrong." Mohan is reading them aloud without noticing. No seat has been sold twice. Everybody is waiting.

Now go back five minutes.

It is **month 15**. MelaPass now runs as services on **Azure Container Apps** (Chapter 2). Events move through a **Service Bus** topic (Chapter 3). Jobs that come in sudden bursts run on **Azure Functions** (Chapter 4). Things feel calm. Then the **Monsoon Beats** concert tour announces an extra London date.

At 09:58 you are standing behind **Suresh**, the on-call engineer, looking at his dashboard. **Mohan**, the product manager, has promised the promoter a smooth sale. At 10:00 the sale opens.

By 10:01 the event page gets **50,000 views a minute**. That is about 830 page loads every second. Fans are not booking yet. They are only looking:

- which blocks are left;
- what the prices are;
- whether the "selling fast" label has appeared.

Every refresh asks the same questions again.

Each page load makes two calls:

1. It asks `catalogue-api` for the event details (title, times, prices). This is cheap.
2. It asks `booking-api` for seat availability.

Since [Chapter 3](#arch-event-driven), `booking-api`'s projector has kept a **seat map view** up to date. This is a table in `sqldb-booking` with one row per seat, next to the orders. The availability call runs **five SQL queries** against it.

One of them counts the free seats in every block of a 20,000-seat arena. That is about **250,000 queries a minute**. All of them hit the database that also stores every paid order.

By 10:03 the database CPU is stuck at 100%.

- Seat holds still work. They only add a new line to the seat ledger (the list of seat records) in Cosmos DB, not SQL.
- Saving a paid order in `sqldb-booking` normally takes 0.3 seconds. Now the slowest ones take 9 seconds.
- Some fans see "Something went wrong" just after paying.
- The projector that updates the seat map view falls behind too. So the page shows older and older numbers.

Suresh moves the database to a bigger size. It helps for four minutes. Then the waiting page loads fill it up again.

No seat is sold twice, because the seat ledger's add-only rule still works. But the sale is slow and annoying. About 1,900 fans give up at the payment page. **Sunita**, the CEO, sees that number the next morning.

At the review meeting, **Amit**, the lead developer, looks unhappy. He wrote the availability queries in month 12.

"That query was right," says **Arjun**, the principal architect, at once. "It was built for a few hundred views an hour. It did that job for months. Nobody asked it to handle 50,000 views a minute. The system let it share the same path as the bookings. That is a gap in the design. It is not one person's mistake."

**Neha**, the junior developer, asks what everyone is thinking. "Why not just buy a much bigger database for drop days?"

"You can," Arjun says. "Suresh did, and it gave us four minutes. But look at what the database was doing. It counted the same 20,000 seats hundreds of times a second. The answer only changes a few times a second. You would be using the database that protects every paid order as a noticeboard. And you would pay for that big size all month, even on a quiet Tuesday."

He draws two boxes on the whiteboard. "Booking and browsing are different jobs. Bookings need to be correct, one at a time. Browsing needs to be fast, for thousands of people at once. It is fine if it is one second old. Let's give each job its own path. That is CQRS."

Mohan has one question: "Can we do it before the second Monsoon Beats date? That is six weeks away."

"We will do it in two steps," Arjun says. "This week, a small change in the code that costs nothing. Then, before the next drop, a proper read side that never touches the booking database."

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

- **Before:** browsing and booking share one path and one database. So a crowd of browsers slows down every paid order.
- **After:** `booking-api` has two kinds of endpoint (web address the app calls).
  - Query endpoints read a ready answer from Redis and Cosmos DB.
  - Command endpoints write seat events to the ledger and orders to Azure SQL.

Seat events move through the change feed to the read side, so the page stays up to date. No browsing request ever touches Azure SQL.

> **In plain English:** stop asking the booking database every "how many are left?" question. Write the answer somewhere cheap and fast. Update it whenever a seat changes.

Look at what happened that morning. Bookings did not cause the problem. They suffered from it. Almost every CQRS story starts like this. A cheap question is asked so often that an expensive, important job cannot get done.

> **Mini-challenge:** at 10:03, seat holds were still quick, but saving a paid order took 9 seconds. Both happen inside `booking-api`. Why did one stay fast and the other become very slow? What would doubling the database size have done to each?

<details><summary>Answer</summary>

Holds are added to `seat-events` in Cosmos DB, which the crowd never touched. Orders go to `sqldb-booking`, which was answering 250,000 availability queries a minute. A bigger database does nothing for holds.

It only gives orders a few more minutes, as Suresh saw, because the crowd grows and the database does not. So move the crowd away. Do not just make the database bigger.

</details>

## The Simple Concept

**CQRS** means you use separate code to change things and to show things. A **command** changes something. A **query** only looks at it.

**In plain English:** CQRS uses separate code for "change something" and "show me something". Often the data is separate too. This is because the two jobs need opposite things: changes need care, and showing needs speed.

**The everyday analogy:** think about a busy curry restaurant on a Friday night.

At the **order window**, one careful person takes each order. They check the kitchen really has the dish, take the money and write the ticket. They serve only one customer at a time. They must never sell the last lamb curry twice.

On the wall by the door is a **specials board**. Many people read it at once: what is available tonight, the price, what has sold out. Nobody waits in a queue to read it. When the kitchen calls out "lamb curry is gone", a waiter updates the board.

Now imagine there is no board. Every person who only wants to look must queue at the order window. They ask, "What do you have, and how much is it?" The careful person spends the whole night answering questions, not taking orders. That is exactly what happened to `sqldb-booking` at 10:01.

Two more details complete the picture:

- The board can be **a few seconds behind**. It might still show "2 lamb curries left" just after the last one sold. That is fine, because the order window checks again before taking money. The board is for looking. The window is for deciding.
- The board is **shaped for readers**. It does not show the recipe, the supplier or the stock in grams. It shows exactly what a customer needs, in the order they read it.

One waiter updates the board in the correct order. In software, news can arrive twice, late or in the wrong order. So the updater must be smarter than a waiter with chalk (see [When things go wrong](#arch-cqrs/h-when-things-go-wrong)).

Here is how the restaurant matches MelaPass:

| In the restaurant | In MelaPass |
|---|---|
| The order window, with one careful person | The **write side**: `booking-api`'s command endpoints. They handle **commands** such as "hold seat F12". |
| The kitchen's stock book | The **write model**: the seat ledger `seat-events` and the orders in Azure SQL `sqldb-booking` |
| "Lamb curry is gone!" shouted from the kitchen | An **event** such as `SeatSold` or `SeatReleased` |
| The waiter who updates the board | The **projector**, a small function that reads events and updates the read model |
| The specials board on the wall | The **read model**: a ready document in Cosmos DB `event-page-view` |
| A photo of the board on everyone's phone | The **cache** copy in Azure Managed Redis |
| Customers reading the board | **Queries**: fans loading the event page, answered by `booking-api`'s query endpoints |
| The board being a few seconds behind | A **stale read**, which is normal and safe here |

Now let's explain the words.

- A **command** is a request to change something. Its name is an order: `HoldSeat`, `PlaceOrder`, `RequestRefund`. It can be refused ("that seat is gone"). It returns very little: "done" or "no, because...".
- A **query** asks a question and changes nothing. "Show me the event page." "How many seats are left in Block F?" Asking twice gives the same answer and harms nothing.
- A **model** is the shape of the data and the code that works on it. CQRS says this: the best shape for checking rules is rarely the best shape for showing a page.
- The **write model** is shaped for rules: the seat ledger's add-only rule, orders, transactions.
- The **read model** is shaped for screens. There is one document per event page. It is already joined, already counted and ready to send.
- A **projection** (or projector) is the code that turns changes on the write side into updates on the read side. It puts the facts onto the board.

#### Commands and queries in the wild

Real requests do not come with labels. Here are four from drop day:

| Request | Command or query? | Why |
|---|---|---|
| `POST /holds` "hold F12 for me" | Command | It changes the ledger and can be refused |
| `GET /events/{id}/availability` | Query | Asking twice changes nothing |
| `GET /me/tickets` | Query, but read from the **write** side | The fan must see a purchase made a second ago |
| `POST /holds/{id}/extend`, returning the new expiry time | Command | A small return value is fine. It still changes something. |

The test is: **"if this ran twice, would the world be different?"**

- If yes, it is a command. It belongs on the careful side.
- If no, it can be answered from a copy.

**Edge cases and exceptions:**

- **A command that returns data.** Placing an order may return the order ID or the reason for refusing. It should not return a newly built page. If it does, the command path is doing the query path's job.
- **A query that must be exact.** The fan is about to act on "Is my payment complete?". Read it from the write side, never from the read model.
- **A command that looks like a query.** "Show me the price and lock it for ten minutes" creates a promise. Treat it as a hold.

Bertrand Meyer made an older rule called **command-query separation**. It says a method either changes data or answers a question, never both. CQRS applies this idea to whole models, not just methods. It promises separation, and nothing more.

> **Aha!** CQRS is not a product or a framework. It is one decision: "the code and data that change things are separate from the code and data that show things." Everything else is about how far apart you put them.

There are two sizes of CQRS. You should know both.

| | **Simple CQRS** | **Full CQRS** |
|---|---|---|
| Databases | One database | A write store and one or more read stores |
| What is split | The code. Command handlers and query handlers are separate classes, with separate models. | The code **and** the data |
| How reads stay up to date | They read the same tables, so they are always up to date | Events or a change feed update the read store, a moment later |
| Stale reads | None | Yes, usually under a few seconds |
| Effort | Small: you reorganise the code | Larger: new store, projector, monitoring |
| MelaPass | The quick step in week one | The real fix before the next drop |

Most teams should start with **simple CQRS**. Move to **full CQRS** only for the screens that need it. MelaPass did exactly that. Only the event page and the "what's on" list became fully separate. The rest of the app stayed simple.

> **Boundary check:** separating code alone makes nothing faster. Full CQRS moves read work away from the write store, but only for screens that have read models. The price is a copy that can be behind, become wrong and need rebuilding. It never makes a write safer. For example, two fans can still tap F12 at the same moment. Only the command side decides who gets the seat.

> **Interview tip:** when asked "what is CQRS?", first give the one-line answer: "separate the model that changes data from the model that reads it". Then say there are two levels: one database, or separate stores. Say you would start with the first. Interviewers check whether you know that CQRS does **not** need event sourcing (saving every change as an event) or a second database.

> **Mini-challenge:** Mohan wants a "selling fast" label based on page views. Amit's first idea is to add one line to the availability query code. It would add 1 to a `ViewCount` column in `sqldb-booking` on every call. What does this do to the CQRS split, and what would you suggest instead?

<details><summary>Answer</summary>

It secretly turns the busiest query into a command. That means 830 writes a second to the booking database, all on the **same row**, each waiting for that row's lock. That is the 10:03 problem again.

Keep the query read-only. Send a click event from the app (MelaPass already has Event Hubs for clicks). Count the views somewhere else.

Let the projector write `badge` into the read model like any other field.

</details>

## How It Works (The Flow)

Neha looks at Arjun's two steps. "If step two is the real fix, why don't we start there?"

"Because step one needs one week and no new service," Arjun says. "We only split the code. Then we have time to give the busy page its own small store."

That store is a **read model**. It holds the answer ready, in the shape the screen needs. For example, it says "Block F: 3 free", and nobody has to count seats first.

> [!IMPORTANT]
> The read model is only a copy. Every command must check the real data again before it changes anything.

MelaPass took the two steps Arjun promised.

- Step one, simple CQRS, went live in the first week.
- Step two, full CQRS, went live before the second Monsoon Beats date.

Go through both, because you will see both in real jobs.

### Step one: simple CQRS, same stores

**In plain English:** keep one database. Give the "show me" code and the "change it" code separate classes and models. Add a small table of ready counts, so reads never count everything again.

**The everyday analogy:** the restaurant keeps one kitchen. The cooks keep a running count on a note near the serving counter: "lamb curry: 2 left". People who ask get the number from the note. Nobody counts the fridge again. But the note is still inside the busy kitchen. So every look still takes some kitchen attention. That is why step one helps but does not finish the job.

In the first week, Amit and Neha changed only the code and one table. Nothing new was set up in Azure.

1. They split `booking-api` into **command handlers** (`HoldSeat`, `PlaceOrder`, `ReleaseSeat`) and **query handlers** (`GetAvailability`). The two never share a class.
   - Command handlers load everything they need and check every rule.
   - Query handlers use Entity Framework Core's `AsNoTracking()` and read straight into a small response object. So EF Core does not track changes for reads.
2. They added a small **`BlockSummary`** table in `sqldb-booking`. It has one row per block per event, holding "seats free". The projector from Chapter 3 already updates the seat map view for every seat event. Now it also updates the block's summary row **in the same SQL transaction**. So the summary can never disagree with the seat rows.
3. The availability query now reads 12 summary rows. It no longer counts 20,000 seats. It went from five queries to one.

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

It's still one service, but its code now has two halves. Look for the box that both halves still need.

- Commands go through the command handlers. These add seat events to the ledger and save orders in Azure SQL.
- Queries go through the query handlers. These only read the small `BlockSummary` table.

The two sides still meet in the same database, `sqldb-booking`, because the orders and the summary are stored together.

In a load test (a practice run with fake traffic), the database CPU fell from 100% to about 60% at the same traffic. That is a real gain for one week's work. That is why simple CQRS is always the first step.

Here are the numbers behind that drop, for one busiest minute:

| | Before step one | After step one |
|---|---|---|
| Page loads in the minute | 50,000 | 50,000 |
| Availability queries per page load | 5 | 1 |
| Availability queries reaching `sqldb-booking` | about 250,000 | about 50,000 |
| Rows touched by the heaviest query | about 20,000 seats, counted | 12 summary rows, read |
| Extra write work | none | One summary-row update per seat event, inside the projector's existing transaction |

Queries fell by four-fifths. Rows per read fell by more than a thousand times. But 50,000 queries a minute still reach the booking database. That number still grows as the crowd grows.

"60%!" Mohan says. "Then we're ready."

"We're ready for the last crowd," you say. "Your plan for the second date is bigger. Then we're at 100% again."

So it was not enough. Browsing and paid orders still shared one CPU, one memory and one transaction log.

Azure SQL Database keeps old versions of rows by default (read committed snapshot isolation is on). So readers do not block writers with locks. But they still share the same machine.

> **Watch out!** A tempting middle step is a **read-only copy** of the same database. An example is a Hyperscale named replica in Azure SQL Database (up to 30 per primary, the main database). It moves read CPU away from the primary, which helps. It does **not** change the shape of the data. So you still do joins and counts for every page view. It is good for reports, but less good for a page hit 830 times a second.

> **Boundary check:** simple CQRS gives clearer code and cheaper queries. It never gives separation of resources. There is still one CPU, one log and one connection pool. So a big enough crowd hurts the writes again. It has no stale reads only because the summary changes **in the same transaction** as the seat rows. If you update it "later" (by a timer or a queue), you have built a small full CQRS without its monitoring.

**Edge cases and exceptions:**

- **Someone edits seat rows by hand.** A support script that skips the projector leaves the summary wrong. Send every change through the projector. Run a count every night and raise an alert on any difference.
- **Two writers on one summary row.** Several projector workers would wait for the lock on Block F's row. Keep one writer per block. The change feed's order within each partition already does this.

### Step two: full CQRS, separate stores

**In plain English:** give the busy screen its own small store that already holds the answer. Keep it updated by listening for every change. Then browsing never touches the booking database.

**The everyday analogy:** the restaurant moves the specials board outside, where the queue forms. A runner carries each "lamb curry is gone" message out to it. But if the runner drops a note or swaps two notes, nobody notices until a customer complains. So software needs alarms and replay tools that a restaurant never needs.

For the second date, the event page got its own store, shaped exactly like the page. Here is a seat hold and a page view, step by step. The numbers match the diagram below.

1. **Fan A taps "Hold F12".** The app sends the command to `booking-api`'s command endpoint.
2. **`booking-api` adds `SeatHeld`** to Block F's stream (list of events) in the seat ledger. The ledger is the Cosmos DB container `seat-events` from [Chapter 3](#arch-event-driven). The add-only rule decides who gets the seat. If someone else wrote the next line first, Fan A is told the truth. The event carries:
   - the event ID;
   - the block;
   - the new "seats free" count (3);
   - a **sequence number** that only ever goes up within the block.
3. **When Fan A pays**, `booking-api` saves the order in `sqldb-booking` and adds `SeatSold`. The event page never reads the orders table.
4. **The Cosmos DB change feed** notices each new seat event. The change feed is a running list of every insert and update in a container, in order within each partition. It wakes an Azure Function called the **projector** and gives it a batch of new seat events.
5. **The projector updates the read model.** This is one small JSON document per event in the container `event-page-view`. It sets "Block F: 3 free" and the new sequence number. It ignores any event older than what the document already holds.
6. **The projector refreshes the cache.** It writes the updated document into **Azure Managed Redis** (`redis-melapass-prod-uks`) under the key `event-page:{eventId}`. The key expires after 30 seconds, as a safety net.
7. **Fan B loads the event page.** The app calls `booking-api`'s query endpoint, `GET /events/{id}/availability`. This reads `event-page:{eventId}` from Redis. Almost every request ends here, in a few milliseconds, and never touches a database.
8. **On a cache miss** (Redis does not have it), the query endpoint does one **point read** from `event-page-view`. It reads by ID and partition key, which is the cheapest read in Cosmos DB. Then it puts the result back in Redis.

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

Read the left half from the top:

- Fan A's command reaches `booking-api` (1).
- It adds a seat event to the ledger (2).
- After payment, it saves the order in Azure SQL (3).

Then follow the event down:

- The change feed wakes the projector (4).
- The projector updates the `event-page-view` document (5) and the Redis copy (6).

The right half is the read path. Fan B's request reaches `booking-api`'s query endpoint. It answers from Redis (7). It uses `event-page-view` only on a miss (8). Nothing on the right touches Azure SQL or the seat ledger.

The event details on the page (title, start time, prices) still come from `catalogue-api`. They rarely change and are easy to cache. The app makes that call at the same time as the availability call. [Chapter 6](#arch-gateway-bff) moves this combining into a backend-for-frontend (a server built for one kind of app).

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

Everything the availability panel needs is already counted. `booking-api` returns it almost unchanged. The `seq` values let the projector ignore old or repeated events.

> **Aha!** Here, CQRS lives **inside one service**. `booking-api` owns the commands, the seat ledger, the projector, the read model and the query endpoints. Seat events stay private to booking, as Chapter 3 required. The query endpoints run in the same container app, but they only touch Redis and Cosmos DB. So a crowd of browsers cannot slow down a paid order. If reads ever leave too little room for commands, the query endpoints can move into their own container app. The read model does not need to change.

#### One second of the second drop, worked through

The page loads and hit rate come from the results table later. The seat-event counts are illustrative (example figures).

| What happens in that second | How many | Where it goes |
|---|---|---|
| Page loads asking for availability | about 1,030 (62,000 a minute) | `booking-api` query endpoint |
| Cache misses (0.4%), answered by a point read | about 4 | `event-page-view`. The rest are answered by Redis. |
| Seat events added (holds, sales, releases) | say 25 | `seat-events`, by the command side |
| Projector writes after grouping by block | say 8 patches and 8 Redis writes | `event-page-view` and Redis |
| Queries reaching `sqldb-booking` | 0 | nowhere |

Notice this: the projector's work grows with **seat changes**, not **page views**. If the crowd doubles in the same arena, the projector hardly notices.

> **Boundary check:** one document per page works because the page is small. A **per-seat** map of 20,000 seats would get close to Cosmos DB's 2 MB limit for one item (check the current docs). In that case, use one document per block. Also, the read side only protects the write side from **reads**. A crowd pressing "Hold" still hits the seat ledger.

**Edge cases and exceptions:**

- **Many misses at once after a quiet time.** The Redis key expires 30 seconds after the last write. If a crowd arrives just after a quiet period, every request misses at once. The one-second copy in the app's memory reduces this. Letting only one request per replica (running copy of the app) refill the key removes it. See [the cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd).
- **A seat event before the page exists.** Say a test hold arrives before the document is created. The patch fails with 404, not 412, and the projector does not catch it. So create the document inside the "put on sale" command, before any hold is possible.

### Two ways to carry the news: change feed or Service Bus

The read side must hear about every change. MelaPass had two good options.

**The everyday analogy:** the change feed is like a shop's **till receipt roll**. Every sale is printed automatically, in order, in the shop's own codes. Service Bus is like the shop's **newsletter**. Someone must write it, but it uses clear language and anyone may subscribe. Only one person at a time can read a paper roll. But many readers can read a change feed from different points at once. Each keeps its own bookmark (called a lease).

| | **Cosmos DB change feed** | **Service Bus topic** |
|---|---|---|
| What it is | A built-in, ordered list of changes to a Cosmos DB container | A message broker (middle service). The write side sends, and subscribers receive. |
| Works when the write store is | Cosmos DB | Anything, including Azure SQL |
| Who sends | Nobody. Cosmos DB records every change for you. | The write side must send the message |
| Ordering | In order within one partition key | In order only with sessions. Otherwise roughly in order. |
| Default mode | "Latest version": you see the newest version of each changed item, not deletes | Each message is delivered at least once to each subscription |
| Easiest reader | An Azure Functions Cosmos DB trigger | An Azure Functions Service Bus trigger |
| Who may read it | Only the owning service, because it shows private data | Any service that subscribes to a public event |
| MelaPass uses it for | The event page read model, because seat events already go into `seat-events` | Sending `OrderPlaced` to tickets, email, loyalty and analytics (Chapter 3) |

MelaPass reads seat events from the **change feed**. They are already in `seat-events`, and the read model belongs to the same service. Suppose another service, such as `catalogue-api`, owned the event page.

Then it would subscribe to a public event on Service Bus, because it must never read booking's ledger. Both ways work. Pick **one** source for each field on the page. Otherwise two sources will keep overwriting the same number. For example, one says "3 free", the other says "4 free", and the page jumps between them.

#### One `SeatSold`, carried both ways

| Step | Change feed way (what MelaPass built) | Service Bus way (the other option) |
|---|---|---|
| 1 | `booking-api` adds `SeatSold` to `seat-events` | `booking-api` adds `SeatSold` to `seat-events` |
| 2 | Nothing else. Cosmos DB records the change itself. | `booking-api` must **also** send a message to a topic |
| 3 | A crash between steps? The change is already in the feed. Nothing is lost. | A crash between steps 1 and 2? The seat is sold but the message is never sent. The page shows F12 free until something else changes Block F. |

Row 3 is the main point. "But we send the message right after saving," Amit says. "What can happen in one millisecond?"

"A crash," says Suresh.

Saving and then sending are two actions, and a crash can happen between them. This is called the **dual-write problem**.

The fix is the transactional outbox (save the message with the data, send it later) in [Chapter 8](#arch-data-workflow-patterns/h-transactional-outbox). The change feed avoids the problem because the write **is** the news.

> **Boundary check:** by default, the change feed uses **latest version** mode. It may show only the last of several quick updates to an item, and it never shows deletes. That is harmless for `seat-events`, where events are only ever added. (The snapshot documents do change, and the projector skips them.) For items that are edited, this would be a real gap. The **all versions and deletes** mode solves it but needs continuous backup (check the current docs).

**Edge cases and exceptions:**

- **Wrong order on Service Bus.** Without sessions, `SeatSold` (seq 1288) can arrive before `SeatHeld` (seq 1287). The `seq` check means order does not matter: the older event is skipped.
- **The source is Azure SQL.** A SQL table has no change feed. Use the outbox, or a SQL change-tracking feature, and send from there.

> **Mini-challenge:** the catalogue team wants a "sold out" label on their search results, which `catalogue-api` owns. Their lead says, "Just give us read access to the `seat-events` change feed. It is already there and it is free." What do you answer, and what do you offer instead?

<details><summary>Answer</summary>

Say no, politely. If they read booking's private store, booking could never change its internal event format. It also breaks Chapter 3's rule that seat events stay private.

Offer a small public event instead, such as `EventSoldOut`, sent on Service Bus through the outbox. The catalogue team keeps its own very small read model. Booking stays free to change its ledger.

</details>

> **In plain English:** the change feed is Cosmos DB telling you "here is what changed". Service Bus is your own code telling everyone "here is what changed". Use the one that is already there, and that you are allowed to read.

### Stale reads, in plain words

**In plain English:** a **stale read** means you looked at something just before it was updated. You see the old answer for a short time.

**The everyday analogy:** you already live with stale reads. A railway station board still says "on time" for a few seconds after the driver reports a delay. Your banking app shows yesterday's balance until a payment goes through. Nobody calls these bugs, because the board and the app are only for **looking**. The real decision (boarding, paying) is checked somewhere that is always up to date. The station board is a few seconds late. But a read model can be behind by **any** amount. It could be milliseconds, or as long as the projector is down. Nothing on screen tells you which.

In MelaPass, the gap between a seat being held and the page showing it is usually **under two seconds**. The system is built so an old page cannot cause a wrong booking:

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

1. Fan A holds F12.
2. A moment later, Fan B loads a page that still shows the old count. The projector has not caught up yet.
3. Fan B tries F12. The **command side** checks the seat ledger and says no, and suggests other seats.

"So our page tells lies?" Mohan asks.

"It tells the truth from a second or two ago," Arjun says. "Fan B loses one second, not money. That's annoying, but never dangerous."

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

- The top line is the truth in the seat ledger. It changes as soon as the event is added.
- The second line is what the page shows. It is about a second and a half behind.
- Fan B looked during that gap.

Three rules keep stale reads harmless:

- **Decide on the write side.** Every command checks the truth again. Never let the read model approve a booking.
- **Use honest wording.** "Fewer than 10 left" stays true longer than "3 left". MelaPass shows ranges, not exact numbers, once a block drops below 50.
- **Read your own changes from the write side.** After you book, your "My tickets" screen reads your orders from `sqldb-booking`, not from the read model. So your booking never seems to disappear. (Some teams instead update the screen at once in the app, and let the read model catch up.)

#### How stale is stale? Adding up the gap

"Under two seconds" is the total of several small delays. Each one has its own cause. These are illustrative figures for a busy drop:

| Part of the gap | Typical | What makes it longer |
|---|---|---|
| Change feed delivers the event | Well under a second while events keep coming | A quiet time: the trigger waits a few seconds between empty checks (check the current docs) |
| Projector patches the document and Redis | Tens of milliseconds | Throttling (the service says "slow down", code 429). Waiting work after a restart. |
| `booking-api`'s copy in memory | Up to 1 second | Nothing. It is fixed. |
| The fan's screen | Instant | A phone left open on the page without refreshing |

Suresh's alert watches the **whole** gap: from the event's time to the moment it reaches the read model.

> **Boundary check:** "eventually" has no built-in maximum time. If the projector is down for ten minutes, the page is ten minutes old, and nothing fails loudly. That is acceptable only because no decision is made on the read side. Never let an old value become a **promise**. For example, a fan taps "Buy" on a page with an old price. The order command checks the price again, and the fan sees the final price before paying.

**Edge cases and exceptions:**

- **Numbers that go backwards.** Each replica keeps its own one-second copy. So refreshes that reach different replicas can show an older count after a newer one. Return each block's `seq`. The app ignores anything older than what it already shows. This is a cheap way to make sure values never go back in time ("monotonic reads").
- **A hold that expires.** An unpaid hold creates `SeatReleased` after ten minutes, and the count goes **up**. Say "currently sold out" until the event closes.

> **Mini-challenge:** a fan emails support: "Your page said Block F had 4 seats. I refreshed and it said 6. I refreshed again and it said 4. Is your system broken?" Suresh checks: the projector is healthy and the lag is 1.2 seconds. What is happening, and is it a bug?

<details><summary>Answer</summary>

It is not a correctness bug. There are two possible reasons. The counts really changed (two holds expired, then two new holds started).

Or the refreshes reached replicas that took their one-second copies at different moments. Every number was true very recently, but it looks broken. Send each block's `seq` and let the app keep the newest one. Ranges ("fewer than 10 left") hide the rest.

</details>

> **Interview tip:** say "eventual consistency" (the copy catches up after a short time). Then explain it in one go: "the read side matches the write side soon, usually within a second or two. Every important decision is checked on the write side." Interviewers are waiting for that second part.

### When things go wrong

**In plain English:** full CQRS adds new ways to fail. Almost all of them are on the **read side**. The page becomes old, slow or wrong while bookings continue. Notice quickly, then fix the copy from the truth.

**The everyday analogy:** the runner takes a tea break. The board outside stops changing, but the order window keeps selling correctly. When he comes back, he works through the waiting notes. A runner knows when he drops a note. A projector that skips an event does not know. So alarms matter more than careful work.

**The projector stops.** One evening, a bad release makes the projector fail on every batch. The availability panel stays at its old numbers. Bookings continue without any problem, because they never touch the read side.

Suresh's alert fires when the change feed lag (how far behind the projector is) passes 30 seconds. He goes back to the previous version. The projector continues from its last saved position.

The Functions trigger stores this position in a small **lease** container. It catches up in under a minute and no data is lost. That is the great benefit of a change feed: progress is saved, so a stopped reader continues from where it was. It does not start again.

**Redis is unavailable.** The query endpoint uses point reads on `event-page-view` instead. Pages get a little slower and Cosmos DB does more work, but they still load. To stop a flood of these reads, `booking-api` also keeps a one-second copy in its own memory.

[Chapter 7](#arch-resilience) adds a circuit breaker (stop calling for a while after failures) around this call.

**An event arrives twice, or late.** The change feed and Service Bus both deliver **at least once**. So the projector will sometimes see the same event twice, or an older event after a newer one.

The projector is **idempotent**: doing the same update twice has the same effect as doing it once. It is like pressing a lift button twice. It does this with the `seq` number.

It writes a block's count only if the event's number is newer than the stored one.

**The read model is wrong.** A bug in a new projector version writes wrong counts for an hour. For example, the page says "30 free in Block F", and there are 3. The seat ledger is fine, because the read model is only a copy. Neha:

1. fixes the projector;
2. builds a new copy of `event-page-view` by reading the change feed from the beginning, with a new lease;
3. waits for it to catch up;
4. switches the query endpoint to it.

This is the same replay you saw in Chapter 3.

> **Watch out!** "Continues from its last saved position" assumes a failed batch is not marked as done. With the Azure Functions Cosmos DB trigger, check the current docs for what happens after an unhandled error. If the lease moves forward anyway, the batch is skipped. MelaPass gives `ProjectEventPage` a retry policy with exponential backoff (waiting longer after each try). Check which retry options the trigger supports. Every event carries the block's **total** count, so the block's next event repairs a skipped one. But a block with no new events stays wrong.

#### Rebuilding without a blackout

Here is Neha's rebuild, step by step (times are illustrative):

1. **Create a new container**, `event-page-view-v2`, with the same `/eventId` partition key.
2. **Start a second projector** on it. Give it a **new lease prefix** and make it read from the beginning. **Switch off its Redis writes**, or it would push weeks-old counts into the live cache. The old projector keeps serving fans in the meantime.
3. **Let it catch up.** In practice runs, this took about 20 minutes for a season of seat events.
4. **Check it.** For some events, count free seats per block again from the ledger. There must be zero differences, or you do not switch.
5. **Switch** the query endpoint using a setting, clear the Redis keys, and remove the old container a day later.

> **Boundary check:** a rebuild is only as good as its source. It works here because the seat ledger keeps every event. A broker that deletes messages after some days cannot replay them. Then you would calculate again from the write store. Rebuild time grows as history grows, so measure it again from time to time.

**Edge cases and exceptions:**

- **A poison event** (a broken event that always fails, for example one without a block name). One bad event makes every retry fail, and blocks that block's updates for ever. Catch errors for each event. Move the bad event to a "failed events" container, raise an alert, and continue.
- **A block missing from the document.** Say Block M is added late. Then `c.blocks.M.seq` does not exist, so the condition is never true. Every Block M event is skipped with 412, **without any warning**. The command that adds a block must also add it to the read model at `seq` 0.
- **Several instances writing to Redis at once.** Once `seat-events` covers several partition ranges, different instances can process Blocks A and F at the same time. Each writes the **whole page** to Redis. If the older page arrives last, Block F shows an old count until the next write or expiry. Add a version check in Redis, or delete the key instead (see the projector's mini-challenge).

> **Mini-challenge:** after the bad-projector hour, someone suggests a shortcut: "Don't build a new container. Just reset the lease on the current projector, so it replays from the beginning into `event-page-view`. Same result, less work." What happens to the wrong counts?

<details><summary>Answer</summary>

Nothing happens to them. The buggy projector wrote wrong **counts** with correct `seq` values. During the replay, no event is newer than what is stored.

So every patch is refused with 412, and the wrong numbers stay exactly as they were. That is why Neha rebuilds into a new container, where every block starts at `seq` 0. The check that blocks duplicates also blocks the repair.

</details>

> **Watch out!** A read model is a copy. Any copy can become different from the original. Always have a way to **rebuild** it from the source of truth, and test the rebuild before you need it.

### A copy of the data needs a copy of the access rules

A **read model** is a second copy of your data, shaped for fast reading. The write side usually checks who may do what. That check doesn't travel with the copy. You have to build it again on the read side.

It goes wrong in two ways. First, the projector (the code that builds the copy) drops the fields that the rules need. For example, a search document for MelaPass holds the event name and seat block, but not the venue that owns it. Then no filter can work. Second, the query trusts a value from the browser, such as `venueId=17`. Anyone can change that value.

Fix both ends. The projector stores the owner fields in every document. A query service takes the user's venue from the signed token, never from the request. It adds that filter to every query, and the browser never calls the search store directly. Counts, suggestions and autocomplete need the same filter, because a number also tells a secret.

This drawing shows the safe path.

```mermaid
flowchart LR
  U["Venue staff"] --> Q["Query service"]
  T["Signed token: venue 17"] --> Q
  Q -->|"always adds venue = 17"| S["Search read model"]
```

To see that it works, sign in as staff of one venue and search for another venue's event. You should get nothing, not even a count. Run this test after every change to the projector. Also count documents that have no owner field. The answer must be zero.

## The Microsoft / Azure Stack

**In plain English:** this is the shopping list. Each job in the flow gets one Azure service that does it cheaply and well.

"How many of these are new on our bill?" Sunita asks.

"Three," Arjun says. "One container, one function and one cache. We already had the rest."

Every box in the flow matches one Azure service:

| Part of the flow | Azure service | Why this one | A reasonable other choice |
|---|---|---|---|
| Write API (`booking-api`) | **Azure Container Apps** in `cae-melapass-prod-uks` | Already running there since Chapter 2. Grows with HTTP traffic. | Azure Kubernetes Service, if you later need full Kubernetes control |
| Write model for seats | **Azure Cosmos DB** container `seat-events` in `cosmos-melapass-prod-uks` | The seat ledger from Chapter 3 and the source of truth for seats. Unique item IDs stop double sales. Its change feed is built in. | A SQL table with a unique (stream, sequence) index, sending to an **Azure Service Bus** topic |
| Write model for orders | **Azure SQL Database** `sqldb-booking` on `sql-melapass-prod-uks` | Orders, payment references and idempotency keys (IDs that stop double work), with transactions | Azure Database for PostgreSQL flexible server |
| Projector | **Azure Functions** (Flex Consumption) with a Cosmos DB trigger | Runs only when there are changes. Saves its place in a lease container. Cheap when there is little work. | A `BackgroundService` in a container app using the change feed processor library |
| Read model | **Azure Cosmos DB** container `event-page-view` | Point reads by ID stay fast at any traffic. JSON documents can match the page exactly. | A read table in a separate Azure SQL database |
| Cache | **Azure Managed Redis** `redis-melapass-prod-uks` | Very fast reads from memory for the busiest pages. Takes almost all the drop traffic. | Azure Front Door caching for fully public pages, or a cache in the app's memory |
| Read API | `booking-api`'s **query endpoints**, on Azure Container Apps | Same service that owns the data. They touch only Redis and Cosmos DB. | A separate query container app, if reads ever leave no room for commands |
| Event details | `catalogue-api` on Azure Container Apps | Title, times and prices change rarely and cache well | Kept in the read model, if one team owned both |
| Identity | **Microsoft Entra ID** managed identities (Azure-given logins for apps) | No keys in code. The app proves who it is to Cosmos DB, Redis and SQL. | Keys in **Key Vault** `kv-melapass-prod-uks` (only if a service cannot use Entra) |
| Monitoring | **Application Insights** `appi-melapass-prod-uks` and **Log Analytics** `log-melapass-prod-uks` | Follows the command, the projector and the page read. Raises alerts on projector lag. | Azure Monitor dashboards on the same data |

> **Why Cosmos DB for the read model, and not Azure SQL?** Fans open the event page 50,000 times a minute at a drop, and each view needs one ready document. It needs no join and no report. A separate SQL table could do this too, and the team knows SQL already. Cosmos DB wins here because its capacity follows the crowd without a planned step. **I'd change when** the page needs new filters and joins each month. [Duel in detail](#why-cosmos/h-cosmos-db-or-azure-sql)

> **Why Redis, and not only the memory of each server?** Seat counts change every second during a drop. With server memory alone, each copy of the app gets old at a different moment, and a refresh can show the count jumping back. Redis gives all copies the same number. **I'd change when** the data changes only with a release, such as the list of cities. [Duel in detail](#why-redis/h-redis-or-the-memory-of-the-server)

A few notes for beginners:

- **Why Cosmos DB for the read model?** A **point read** fetches one document by its ID and partition key. It is the cheapest and fastest operation in Cosmos DB. The event page is exactly one document.
  - The partition key is `/eventId`, so each event's page is in its own logical partition.
  - A logical partition can hold up to 20 GB and, in practice, 10,000 RU/s (request units per second, how Cosmos DB measures work).
  - One event page is a few kilobytes, so size is not a problem.
  - The work limit is one reason Redis sits in front. Redis takes the crowd, and Cosmos DB only sees the misses.
- **Why Azure Managed Redis and not Azure Cache for Redis?** Azure Cache for Redis is being closed down. Basic, Standard and Premium end on 30 September 2028. Enterprise tiers end on 31 March 2027. Every new design should use **Azure Managed Redis**. Its in-memory tiers are Memory Optimized, Balanced and Compute Optimized. They differ in how much memory you get for each vCPU (virtual processor). MelaPass picked **Balanced**, a good middle choice for a small, very busy cache.
- **Which consistency level?** A consistency level says how up to date a read must be. Cosmos DB offers five, from strongest to weakest: Strong, Bounded staleness, Session (the default), Consistent prefix and Eventual. The read model is already a second behind by design, so the default **Session** level is fine. Paying for Strong here would gain nothing.
- **Why a function for the projector?** On Flex Consumption, non-HTTP triggers such as the Cosmos DB trigger scale on their own. They scale apart from the HTTP functions in the same app (check the current docs for per-function scaling).
  - MelaPass runs the projector as the function `ProjectEventPage` in `func-melapass-tickets-prod-uks`, next to the ticket-PDF and refund functions from [Chapter 4](#arch-serverless).
  - The booking team owns it. It is part of the booking service, which is why it may read the private seat ledger.
  - The seat map projector from Chapter 3 stays inside `booking-api`.
  - Flex Consumption is the plan to choose. It is GA (fully released) and Linux only. Linux Consumption gets no new features and ends after 30 September 2028.

#### Sizing it on the back of an envelope

Arjun asked Neha to estimate the size of the read side first (illustrative figures):

1. **Peak reads:** 62,000 page loads a minute is about 1,030 a second.
2. **Cache misses:** at a 99.6% hit rate, about 4 a second reach Cosmos DB.
3. **Cost of a miss:** a point read costs about 1 RU per KB (check the current docs). So a 3 KB page is about 3 RU, and misses cost about 12 RU/s. That is very small.
4. **The dangerous case:** Redis restarts empty and every read misses.
   - That is 1,030 reads at 3 RU, or about 3,100 RU/s.
   - All of it goes to **one logical partition**.
   - One logical partition can take about 10,000 RU/s, so it fits.
   - This is why `/eventId` is a safe key, and why the in-memory copy exists as a second shield.

Neha's note to herself: "Size for the **cold cache** (an empty one). The full cache is the easy day."

> **Boundary check:** this set of services is designed for **one busy page per event**, owned by one service. If many services need seat availability, build their read models from a public Service Bus event, not from the private change feed. Say one event's traffic with an empty cache is more than one logical partition can take. Then you need a stronger shield in front, not a bigger Cosmos DB.

**Edge cases and exceptions:**

- **Session consistency, but whose session?** "You can read your own writes" is true only **within one client's session**. The projector writes and the query endpoint reads. So the reader gets weaker guarantees (check the current docs). This is fine for a page that is designed to be a little behind.
- **The projector cannot grow past its leases.** One instance at a time reads each partition range. So extra instances beyond the number of ranges do not clear waiting work faster. Measure the catch-up time. Do not guess it.

Here is the full read and write picture, with Azure product names:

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

- The **write side** is `booking-api`'s command endpoints. They add seat events to the ledger and save orders in Azure SQL.
- The change feed carries the seat events to the projector. The projector keeps the read model and the cache up to date.
- The **read side** is `booking-api`'s query endpoints. They talk only to Redis and, on a miss, to `event-page-view`.
- `catalogue-api` serves the event details at the same time.
- Managed identities from Microsoft Entra ID let every app reach its data without any secret.
- Everything sends its data to Application Insights.

### Build it: the read-model container

The read model needs one new Cosmos DB container. This `az` (Azure command line) command creates it with `/eventId` as the partition key:

```bash
# Create the read-model container in the existing account and database.
az cosmosdb sql container create \
  --resource-group rg-melapass-prod-uks \
  --account-name cosmos-melapass-prod-uks \
  --database-name melapass \
  --name event-page-view \
  --partition-key-path /eventId
```

> **Boundary check:** you cannot change a partition key after you create the container. For a read model, the fix is easy: rebuild into a new container. The command does not set a throughput (amount of work per second). So the container shares the database's throughput or runs serverless, depending on the account (check the current docs). This container must handle a crowd when the cache is empty, so choose that setting on purpose.

### Build it: the projector

**In plain English:** a small function wakes up when there are new seat events. It keeps the newest one for each block. It writes each count into the page only if it is newer than the stored one.

This is the most important part of full CQRS: a function that reads seat events from the change feed and updates the page. It is C# on .NET 10, using the Azure Functions isolated worker model. It shows the shape only. Check the current docs for the exact attribute and option names.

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

- The **trigger** gives the function a batch of new seat events. The `leases` container records how far it has read, so after a restart it continues from there. The `Connection = "Cosmos"` setting points at app settings that use the function's **managed identity**, not a key. An example is `Cosmos__accountEndpoint` (check the current docs for the exact setting name).
- **Skipping snapshots** is important. Chapter 3 keeps one snapshot document (saved summary) per block in the same partition, updated every 200 events. A snapshot is a shortcut for `booking-api`, not news. So the projector ignores it.
- **Grouping by block** means 40 events for Block F in one batch become one write. During a drop, this greatly reduces the number of writes.
- The **filter predicate** (condition) means the patch happens only if the condition is true. If the stored `seq` is already newer, Cosmos DB refuses with status 412 (precondition failed). The function simply skips it. This is what makes the projector idempotent.
- The **Redis write** puts the whole updated page in the cache. So readers do not all miss at once after an update.

The `CosmosClient` and Redis connection are set up once in `Program.cs` with `DefaultAzureCredential`. So the same code works on your laptop (with your own sign-in) and in Azure (with the managed identity). For Redis, the `Microsoft.Azure.StackExchangeRedis` package adds Entra sign-in to the normal StackExchange.Redis client (shape only: check the current docs).

`booking-api` itself creates the read-model document, with every block at `seq` 0, when an event goes on sale.

> **Try this yourself:** run the projector on your computer against the Cosmos DB emulator (a local copy for testing). Insert two `SeatEvent` items for the same block, with `Seq` 5 and then `Seq` 3. Watch the second one get skipped. Then insert the `Seq` 5 event again. Nothing changes. You have just tested idempotency.

> **Mini-challenge:** Amit reviews the projector and suggests one change. Instead of **writing** the new page into Redis, just **delete** the key `event-page:{eventId}`. The next reader refills it from `event-page-view`. "Simpler, and no risk of writing an old page over a new one." Is he right? What do you give up?

<details><summary>Answer</summary>

He is right about that risk: deleting cannot put an old page back. But this page changes several times a second. So every change would cause a burst of misses on one logical partition.

That is a small stampede, again and again. Delete-on-change suits pages that change rarely. A middle way: keep writing, but only if the page's version is newer than the one in Redis (a tiny compare inside the cache).

</details>

## Real-World Use Case

**The feature:** the event page for the second Monsoon Beats London date, and the "what's on" list that links to it.

**The problem.** Six weeks earlier, the event page got 50,000 views a minute. It pushed `sqldb-booking` to 100% CPU and slowed saving paid orders to 9 seconds. About 1,900 fans were lost at the payment page. Mohan expected the second date to be bigger.

**The choice.** In week one, Amit and Neha released simple CQRS: separate command and query handlers in `booking-api`, and the `BlockSummary` table. In practice runs, the database went from 100% to about 60%. This gave the team some time.

Over the next four weeks, they built full CQRS for the event page only.

- Neha wrote the projector, and Amit reviewed it.
- Amit wrote `booking-api`'s new query endpoint. It reads Redis and never touches SQL.
- Suresh added two alerts: change feed lag over 30 seconds, and the Redis hit rate falling below 95%.
- He also wrote a runbook (instructions for problems) page called "the event page looks frozen". Its first line is in bold: **bookings are not affected; check the projector**.

Neha asked a good question while building it. "Why do we need Cosmos DB and Redis? Isn't one enough?"

"Think of a shop," Arjun said. "Redis is the shelf by the till. It is fast, but small, and you refill it. Cosmos DB is the storeroom. It is a bit further away, but it keeps everything and never forgets. If Redis restarts empty, the storeroom refills the shelf in seconds. With only Redis, a restart would send the whole crowd back to the booking database. That is exactly the problem we are solving."

**Pooja**, the mobile developer, checked one more thing. The phone app calls the same availability endpoint, plus `catalogue-api` for the event details. She noticed that the phone now makes several calls to draw one screen, and uses only about a third of the data it receives. This became part of the story in [Chapter 6](#arch-gateway-bff).

They practised with a load test at 70,000 views a minute. Once, they stopped the projector on purpose for five minutes. The page stopped changing, bookings continued, and after restart the projector caught up in 40 seconds.

**The result.** Illustrative numbers from the second date:

| Measure | First date (month 15) | Second date (with CQRS) |
|---|---|---|
| Peak event page views | 50,000 a minute | 62,000 a minute |
| Event page queries reaching `sqldb-booking` | about 250,000 a minute | 0 |
| `sqldb-booking` CPU at peak | 100% | about 35% |
| Saving a paid order (slowest 5%) | 9 seconds | 0.35 seconds |
| Availability call at `booking-api` (slowest 5%) | over 2 seconds | about 40 milliseconds |
| Redis hit rate | n/a | 99.6% |
| How far the page was behind (slowest 5%) | Growing, as the projector fell behind | about 1.4 seconds |
| Fans lost at the payment page | about 1,900 | under 200 |
| Seats sold twice | 0 | 0 |

The last row matters most. Being correct never depended on the read side, before or after. CQRS gave the booking database back to bookings.

Sunita asked about cost. The team made `sqldb-booking` its normal size again, because it no longer had to handle the page crowd. The new Redis cache and Cosmos DB container added to the monthly bill.

But they cost less than keeping the database too big all month. "We stopped paying a bank vault to work as a noticeboard," Arjun said.

**Elsewhere in the industry.** Most large online shops work this way. Product pages and search results come from stores built for fast reading and from search indexes. The checkout writes to a transactional database that checks stock and payment.

Many banking apps do the same. They show your balance from a read copy, while every payment is checked against the main ledger.

#### What CQRS did not fix

In the review after the sale, Suresh showed a graph nobody had watched during the sale: the seat ledger. At 10:00:30, Block F, nearest the stage, got several hundred hold attempts in a few seconds.

For each sequence number in a stream, only one attempt can win. So the others read again and retried, and some fans waited noticeably.

"That is the next problem," Arjun said, "and it is not a read problem. CQRS gave reads their own path. It cannot help many writes that all want the same seat." Making writers wait in a fair queue is the waiting room in [Chapter 9](#arch-change-scale-patterns/h-queue-based-load-levelling).

> **Boundary check:** CQRS removed all the read work from the write store. It did nothing for many writes competing for the same seats, for the payment provider's speed, or for the ledger's one-winner-per-sequence rule in each block. Your own read-to-write ratio, page size and hit rate decide whether the same split is worth it for you.

> **Mini-challenge:** Mohan expects 200,000 page views a minute for a third date, in the same 20,000-seat arena. Order these from most worrying to least: Redis, the projector, `event-page-view`, `sqldb-booking`, the seat ledger.

<details><summary>Answer</summary>

1. **The seat ledger** is the biggest worry. Hold attempts grow with the crowd and hit the same busy blocks. CQRS does not solve this write problem.
2. **`event-page-view` with an empty cache.** About 3,300 reads a second at about 3 RU is close to 10,000 RU/s on one logical partition. So improve the in-app copy and practise a start with an empty cache.
3. **Redis.** One very busy key lives on one shard (one part of the cache), so more shards will not help. Rely on the in-app copy.
4. **The projector** (its work follows seat changes) and **`sqldb-booking`** (page views never reach it) are the least worry.

</details>

## Trade-offs (Pros & Cons)

> [!TIP]
> Use full CQRS only for the few screens that need it. For most screens, a normal table is enough.

**In plain English:** CQRS swaps one problem for another. Before, one database did two jobs badly. Now you look after a copy that must be kept fresh, watched and sometimes rebuilt.

**The everyday analogy:** think of a shop window that matches the storeroom. It sells better than a sign saying "ask inside". But someone must update it, check it daily and redo it after a water leak. And nobody looks at a read model the way a shopkeeper looks at a window. So "check it daily" must be an automatic alert.

Suresh counts on his fingers. "A projector, a cache and two more alerts. And you call that simpler?"

"The bookings are simpler," Arjun says. "Running it is more work. Read each row as one deal: what we get, and what we pay for it."

| | Pros | Cons |
|---|---|---|
| **Speed and growth** | Reads can grow on their own. Add cache or read stores without touching the write side. | You now run and pay for at least one extra store and a projector |
| **Correctness** | The write side stays small, strict and easy to understand | The read side is **eventually consistent**: it can be a second or two behind |
| **Delay** | Pages return in milliseconds from a ready document | Changes take a moment to appear. "Read your own writes" needs extra care. |
| **Cost** | The expensive main database can be sized for writes, not for crowds | Extra services cost money every month, even on quiet days. Cheap when small, but not zero. |
| **Complexity** | Each model is simpler than one model doing both jobs | More moving parts: events, a projector, idempotency, rebuilds, two kinds of bug |
| **Team skills** | Read and write work can be owned and improved separately | The team must understand events, at-least-once delivery and old data |
| **Operations** | A broken read side does not stop bookings | New things to watch: projector lag, cache hit rate, differences between the models |
| **Flexibility** | You can add new read models (a search index, a report) from the same events, without changing the write side | To change the shape of a read model, you must rebuild it from history |

**Use it when:**

- there are many more reads than writes, and the reads hurt the writes (MelaPass: about eighty page views per booking during a drop);
- the screen needs data joined or counted from many places, and doing that on every request is slow or expensive;
- the write side has many rules that are getting mixed up with display code;
- being a second or two behind is fine for the reader, and every real decision is checked again on the write side;
- you already send events (Chapter 3) or use a store with a change feed, so the news is already flowing.

**Avoid it when:**

- the app is mostly simple create, read, update and delete (CRUD) screens with little traffic;
- users must always see their change everywhere at once, and you cannot design around it;
- the team is small and new to events, and a cache or an index would fix the slowness;
- you cannot yet monitor and rebuild a read model, because a silent difference then becomes a silent bug;
- you want it "because it's best practice". It fixes a specific problem. It is not a default.

> **Boundary check:** the costs are not the same each time. The first read model is expensive (store, projector, alerts, rebuild instructions). Later ones reuse the same events and alerts. For example, a sales report can listen to the seat events that already flow. So the honest question is: "is the **first** one worth it, and will others follow?"

### When CQRS is overkill

Amit likes the new pattern. "Shall we do the venue admin portal next?"

"How many people use it?" Arjun asks.

"A few dozen."

"Then the projector would need more care than the whole portal."

So most of MelaPass does **not** use full CQRS, and this is on purpose. Take a screen and ask Arjun's four questions from the top. The first "no" gives you the answer:

| Question | If "no" | If "yes" |
|---|---|---|
| Are reads at least ten times more frequent than writes on this screen? | Stop. Plain CRUD is fine. | Keep going. |
| Is the read slow or expensive, even with a good index and a short cache? | Add the index or cache. Stop. | Keep going. |
| Do the reads hurt the writes, or need data from several services? | Try simple CQRS (one database, two models). | Keep going. |
| Can the reader accept being a second or two behind? | Stay with simple CQRS, or a read-only copy. | Full CQRS is a good fit. |

Three MelaPass screens that failed the test:

- **The venue admin portal**, where venue staff edit gate times and parking notes. A few dozen users make a few hundred edits a week. Plain CRUD, one model.
- **Refund requests.** They are rare, and the person wants to see their request at once. Simple CQRS at most.
- **"My tickets".** Reads are frequent, but each fan reads only their own few tickets, and they must see a new purchase at once. A good index and reading from the write side is enough.

**Edge cases and exceptions:**

- **You already have CQRS but did not call it that.** A search index, a nightly reporting database, a cached page: each one is a read model. Treat them with the same care: one owner, lag alerts, a way to rebuild.
- **The test passes for one field, not the whole screen.** Seat counts needed a read model. Titles and prices did not. Split by field when fields have different needs.

> **Mini-challenge:** the event organisers want a live sales dashboard during drops: tickets sold, money taken and sales per block, updated every five seconds. About 40 organiser staff watch it at once. Use Arjun's four-question test. Simple CQRS, full CQRS, or plain CRUD?

<details><summary>Answer</summary>

40 people every 5 seconds is 8 reads a second. That is far fewer than the writes during a drop, so question 1 says stop. But each read adds up every order of the event on `sqldb-booking`, in the busiest minute of the year.

So use the trick from step one. Keep a small sales summary per block, updated in the same transaction as each order, and point the dashboard at it. If it later becomes a public "sold so far" counter for thousands of fans, run the test again. It would pass.

</details>

> **Watch out!** CQRS is often mentioned together with event sourcing. They are separate patterns. MelaPass's seat ledger uses event sourcing (Chapter 3) and its event page uses CQRS. But you can have either one without the other. Many good CQRS systems keep a normal SQL write model.

**Rule of thumb:** split reads from writes in your code early, because it is cheap. Split them into separate stores only for the few screens where reads are overloading writes. And do it only when you can monitor and rebuild the copy.

> 🔗 **Deep dive:** a materialized view is a saved, ready answer. The strict limits of it and of CQRS are in [Design Patterns: Pattern CQRS](#dp-cqrs-event-sourcing/h-pattern-cqrs) and [Pattern Materialized View](#dp-cqrs-event-sourcing/h-pattern-materialized-view). CQRS in a microservices data design, with code, is in [Services: CQRS, explained simply](#services-data/h-cqrs-explained-simply).

## Common mistakes

Did you also think, like Neha, that Redis alone is enough? Then begin with number 8.

1. **Starting with full CQRS everywhere.** A team gives every screen its own store on day one. Then it spends months looking after projectors for pages nobody visits. **Fix:** start with simple CQRS in code. Move only the busy screens to separate stores, one at a time.
2. **Letting the read model make decisions.** The checkout reads "3 seats free" from the cache and sells without checking again. **Fix:** every command checks the truth again on the write side. The read model is for showing, never for deciding.
3. **A projector that is not idempotent.** It adds 1 or subtracts 1 for each event. So a repeated event makes the count wrong for ever. **Fix:** put the new value (or a version number) in the event and apply only newer versions, as the MelaPass projector does with `seq`.
4. **No way to rebuild the read model.** A bug damages the read store and nobody knows how to refill it. **Fix:** write the rebuild script on day one and practise it. It replays the change feed from the start, or calculates again from the write store into a new container.
5. **Not watching projector lag.** The projector stops without any sign, and fans see an unchanging page for an hour. **Fix:** raise alerts on change feed lag and on the age of the newest event in the read model. Put "bookings are not affected" at the top of the runbook.
6. **Showing users old data about their own actions.** A fan books, returns to the event page and sees the seat still free. Then they panic and book again. **Fix:** read the user's own data from the write side, or update their screen at once in the app.
7. **Two sources writing the same field.** The projector reads both the change feed and a Service Bus subscription, and each overwrites the other's seat counts. **Fix:** one source of news per field, and one projector that owns each field.
8. **Treating the cache as the read model.** The team stores the page only in Redis. A restart empties it, and the crowd hits the booking database again. **Fix:** keep a permanent read store (Cosmos DB here) behind the cache. Then an empty cache refills from the read store, not from the write side.

## Key takeaways

- **CQRS** means the model that changes data (commands) is separate from the model that shows data (queries).
- **Simple CQRS** splits the code over one database. It is cheap, has no stale reads and is always the first step.
- **Full CQRS** gives reads their own store, shaped like the screen, kept up to date by events. Use it for the few screens where reads overload writes.
- At MelaPass, the write side is `booking-api`'s command endpoints: seats in the ledger `seat-events`, orders in Azure SQL `sqldb-booking`. The read model is the Cosmos DB container `event-page-view`, with Azure Managed Redis in front.
- The **Cosmos DB change feed** or a **Service Bus** topic carries the news from the write side to the read side. Use whichever is already there, and only one per field.
- A **stale read** is seeing an answer just before it updates. It is safe as long as every decision is checked again on the write side.
- The projector must be **idempotent**, because events can arrive twice or in the wrong order.
- You must always be able to **monitor** and **rebuild** a read model. A copy you cannot rebuild is a risk.

- Staleness is the total of several small delays, with no built-in maximum. Measure it from start to end, raise alerts on it, and never let an old value become a promise.
- CQRS does not need event sourcing, and event sourcing does not need CQRS, but they work well together.
- Use Azure Managed Redis, not Azure Cache for Redis, in every new design.

## Check yourself

1. In one sentence, what is the difference between a command and a query?

<details><summary>Answer</summary>

A command asks the system to change something and can be refused (for example `HoldSeat`). A query only asks a question and changes nothing (for example "show me the event page").

</details>

2. What is the difference between simple CQRS and full CQRS, and which should you try first?

<details><summary>Answer</summary>

Simple CQRS separates command code and query code but keeps one database, so reads are always up to date. Full CQRS also gives reads their own store, updated by events, so reads can be slightly old. Try simple CQRS first. Move a screen to full CQRS only when reads still hurt writes.

</details>

3. A fan sees "Block F: 3 free", taps a seat, and is told it has just been sold. Is this a bug?

<details><summary>Answer</summary>

No. It is a stale read: the page was a moment behind the truth. The write side checked the seat again and refused the hold, which is exactly how it was designed.

The fix is good wording ("just taken, here are nearby seats") and showing ranges like "fewer than 10 left". Do not try to make the page always exact.

</details>

4. The change feed delivers the same `SeatSold` event twice. How does the MelaPass projector stay correct?

<details><summary>Answer</summary>

Each event carries the new "seats free" value and a sequence number. The projector writes a block only if the event's number is newer than the stored one, using a conditional patch. The second copy has the same number, so Cosmos DB refuses it and the projector skips it. That makes the projector idempotent.

</details>

5. Why does MelaPass keep the read model in Cosmos DB as well as in Redis?

<details><summary>Answer</summary>

Redis is fast, but it is a cache: it can restart empty or remove keys. Cosmos DB is a permanent read store that can refill Redis in seconds with cheap point reads. Without it, an empty cache would send the whole crowd back to the booking database. That is the problem CQRS was solving.

</details>

6. At 10:01 on drop day, Azure Managed Redis restarts and comes back empty. Explain the next ten seconds. What protects `sqldb-booking`, and what could still go wrong?

<details><summary>Answer</summary>

Every request misses Redis and uses point reads on `event-page-view`. Each replica's one-second in-memory copy reduces the load. The projector and the readers refill the keys within seconds.

`sqldb-booking` is never touched, because the query side has no path to it. The risk is throttling (429s) on that event's logical partition if the crowd is big enough, which makes pages slow. Bookings continue anyway.

</details>

## Where to go deeper

These links are optional. They explain the same ideas in more detail.

- [Services: CQRS, explained simply](#services-data/h-cqrs-explained-simply): CQRS as part of "each service owns its data", with ways to query across services.
- [Services: Code, CQRS on Azure, end to end](#services-data/h-code-cqrs-on-azure-end-to-end): a longer C# example of commands, events and a read model.
- [Design Patterns: Pattern CQRS](#dp-cqrs-event-sourcing/h-pattern-cqrs): the strict version, with the limits of the pattern and how it differs from similar ones.
- [Design Patterns: Pattern Materialized View](#dp-cqrs-event-sourcing/h-pattern-materialized-view): the read-model idea alone, without full CQRS.
- [Messaging: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay): how the change feed also works as a reliable event sender.
- [System Design: Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database): removing old cache entries, and its traps, in detail.
- [System Design: The consistency spectrum](#sd-consistency/h-the-consistency-spectrum): strong, eventual and everything between, explained properly.
- [Azure Services: Azure Cosmos DB](#azs-databases/h-azure-cosmos-db) and [Azure Managed Redis](#azs-databases/h-azure-managed-redis): live-system settings for both stores.
- In this track: [Chapter 3](#arch-event-driven) for where seat events come from. [Chapter 6](#arch-gateway-bff) for how web and mobile get the page through a gateway. And [Chapter 8](#arch-data-workflow-patterns) for the outbox and cache-aside.

## Next steps

- [Chapter 6 · API gateway and backend-for-frontend](#arch-gateway-bff)
- [Chapter 3 · Event-driven architecture](#arch-event-driven)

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
