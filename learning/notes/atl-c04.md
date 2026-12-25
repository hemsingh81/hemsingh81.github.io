---
title: Kirana Cart · Ch 4 · The house with inner walls
track: The Architecture Atlas
date: 2026-12-23
summary: A small change to discounts goes live at 18:40. By 19:05, thousands of grocers can't order milk. The two have nothing to do with each other. Or do they?
guess: C
decide: B
---

Fourteen developers have voted for microservices. Before anybody builds anything, one small change to discounts stops the milk of 1,736 shops. This chapter is about walls inside one program, and about when a wall isn't enough.

## Learning objectives

After reading this page, you'll be able to:

- Tell a big ball of mud from a modular monolith, with a number and not a feeling.
- Give each table one owner, and each module one door.
- Guard the walls with database rights and a test in the build.
- Explain service-based architecture, and say when a few big services beat many small ones.
- Decide which part may move out of the house, and which parts should stay.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Kirana Cart has one program for 6,200 grocers. The Discounts module moves its data to a new table. Purchase Orders secretly reads the old one. It finds nothing, so it tells 1,736 shops: "Nothing to order today."

The team blames the size of the program and wants microservices. But the size isn't the cause. **Every module reads and writes the tables of the others**, 57 times in all. If they cut it into services now, the same hidden links would run over a network.

So they build walls first. Each table gets one owner, each module gets one door, and the build fails on a new hole. Later, one part with a real reason moves out. The rest stays in one house.

This card sums up the shape.

| Card | Modular monolith | Service-based |
|---|---|---|
| What it is | One program with strict inner walls; modules talk through small doors | A few big services, often 4 to 12, that usually share one database |
| Best for | One to four teams, a business that still changes shape | Several teams, parts with different load or release days |
| Avoid it when | Parts need different machines, or release days that fight each other | You have one small team, or services must change together each week |
| Team it suits | 3 to 40 people who release together | 10 to 60 people in teams, each with one or two services |
| Where it runs | One process, copied for load, one database with a schema per module | A few processes, one database split into areas by owner |
| Hard part | Keeping the walls when a deadline comes | The shared database: a table change can touch several services |
| First sign you've outgrown it | Teams wait for each other's release | One database is the limit, or two services always change together |
| Simple to build | 4 of 5 | 3 of 5 |
| Easy to change | 4 of 5 | 3 of 5 |
| Easy to test | 4 of 5 | 4 of 5 |
| Grows with load | 2 of 5 | 3 of 5 |
| Stays up | 2 of 5 | 4 of 5 |
| Fast for the user | 4 of 5 | 3 of 5 |
| Low cost | 5 of 5 | 4 of 5 |

The marks are Naksha House's own judgement for a normal case. Your case may differ.

> **Related tracks:** [Modular monolith in C#](#dp-modular-monolith-ddd/h-pattern-modular-monolith) · [Breaking a monolith, step by step](#services-breaking-monolith) · [The big ball of mud](#services-monolith/h-the-big-ball-of-mud) · [Three shapes of one app](#arch-monolith-layered/h-three-shapes-of-one-app)

## Words you need

These words help you talk about parts and walls.

| Word | Simple meaning |
|---|---|
| Monolith | One program that is built and released as one piece |
| Module | A part of the program with one business job, such as Discounts |
| Module contract | The small public door of a module: the only calls that others may use |
| Big ball of mud | A system with no clear parts, where everything can touch everything |
| Coupling | How much one part must know about another |
| Schema | A named area inside a database that groups tables |
| Owner | The one module that may read and change a table |
| Hole | Our word for a place where a module touches another module's table |
| Ratchet | A rule that lets a number go down, but never up |
| Service-based architecture | A few big services, each with a whole business area, mostly on one database |
| Deployable | One thing that you release and start on its own |
| Architecture test | A test that checks the structure of the code, not its results |

## 1 · The client at the door

**Thursday, 8 October, 11:00. Kirana Cart, Rajkot.**

The office is in an old family house. Three years ago James took out the inner walls, because he wanted everybody to talk to each other. Now it's one big hall with fourteen desks.

In the middle of the hall stands a door.

There's no wall on the left of it and no wall on the right. Just a door in its frame, painted green. The builder said it was too good to throw away.

James comes to meet the guests. He walks up to the door, knocks, opens it, comes through, and closes it behind him. All the others walk around it with their tea.

"Does anybody else use it?" asks Rohan.

"In the first week, everybody did," says James.

A *kirana* is a small neighbourhood grocery. Kirana Cart sells the software that runs inside: the till, the stock, and the evening order to the wholesaler. Between 19:00 and 22:00, a shop sees what's low and presses one button. In the night a van brings the milk.

James unrolls a poster. It shows seven circles, joined by many arrows.

"Microservices," he says. "We voted. Thirteen for, none against, and one was at the dentist. When we change something in one corner, something falls down in another corner. In six months it happened five times!"

These are his numbers.

| Metric | Value |
|---|---|
| Shops | 6,200 |
| Shops that order every evening | 2,480, which is 40% |
| Modules in the program | 7: Sales, Stock, Purchase Orders, Discounts, Suppliers, Khata, Reports |
| Database | One PostgreSQL with 214 tables, all in one area |
| Developers | 14, in 3 teams |
| Releases | 2 a week, always the whole program |
| Build and tests | 22 minutes |
| Changes last half-year | 126 |
| Of these, broke a far-away part | 5 |

*Khata* is the notebook in which a grocer writes who will pay later.

Sunita looks at the seven circles. "What do you want to be able to do on the day after?"

It takes them an hour. This is what's left on the table.

| When... | the system must... | measured by... |
|---|---|---|
| a team changes the inside of its module | keep all other modules working | 0 far-away failures in a quarter |
| a developer adds a new link between two modules | make it visible before the release | the build shows it within 22 minutes |
| 2,480 shops order between 19:00 and 22:00 | take each order | 99.9% of orders arrive before 22:00 |
| a wholesaler's system is slow | keep the till working | a sale is saved in under 1 second |

"Nobody wrote *seven circles*," says Sunita.

"No," says James slowly.

At that moment a developer walks past with a laptop. "Discounts goes out today at 18:40," he says. "It's a small one."

**Your guess.** Something far away will break again tonight. What's the real reason that this keeps happening?

- **A.** The program is too big: 14 people release everything together, so each release puts everything at risk.
- **B.** There are too few tests, and the releases go out too late in the day.
- **C.** The parts reach into each other's tables, so nobody can see who depends on a change.

## 2 · The shape, drawn slowly

A modular monolith is **one program with real walls inside**. You build it, release it and start it as one piece. But inside, each business area is a module with its own code, its own tables and one door.

```mermaid
flowchart TD
  subgraph one["One program, one release"]
    sales["Sales"]
    po["Purchase Orders"]
    d1(["Door of Discounts"])
    d2(["Door of Stock"])
    disc["Inside of Discounts"]
    stock["Inside of Stock"]
  end
  sales --> d1
  po --> d1
  po --> d2
  d1 --> disc
  d2 --> stock
  disc --> t1[("discounts tables")]
  stock --> t2[("stock tables")]
```

- **The module** holds everything about one business area: rules, screens, queries. How it's built inside is its own business. See [Chapter 3](#atl-c03) for that choice.
- **The door**, or module contract, is a small list of calls and data types. Other modules may use this and nothing else.
- **The tables** belong to one module. The others don't read them. Not even "only this one time".
- **The database** can still be one server. The walls are names and rights, not machines.

What you *don't* see is a network. A call through a door is a normal function call. It's fast, and it can't get lost.

Now the neighbour. **Service-based architecture** cuts the same house into a few big parts that you release alone.

```mermaid
flowchart TD
  ui["Screens"]
  s1["Service: Shop<br/>sales, khata, discounts"]
  s2["Service: Supply<br/>stock, purchase orders"]
  s3["Service: Reports"]
  db[("One database<br/>an area for each service")]
  ui --> s1
  ui --> s2
  ui --> s3
  s1 --> db
  s2 --> db
  s3 --> db
```

- In the first edition of their book, Mark Richards and Neal Ford give a range of 4 to 12 services, with about 7 as the average.
- Each service holds a whole business area. So most jobs finish inside one service, in one database transaction (a group of changes that all happen, or none).
- The database is usually shared. That's the comfort of this shape, and also its danger.

### One request, step by step

It's 19:10. A grocer opens the order screen. Purchase Orders must know what's low and what's on offer tomorrow, because offers sell more milk.

```mermaid
sequenceDiagram
  participant G as Grocer
  participant P as Purchase Orders
  participant S as Door of Stock
  participant D as Door of Discounts
  G->>P: what should I order?
  P->>S: which items are low?
  S-->>P: milk, sugar
  P->>D: any offers on milk and sugar tomorrow?
  D-->>P: milk, 10 percent off
  P->>P: order more milk than usual
  P-->>G: 56 milk, 8 sugar
```

- Purchase Orders never sees a table of Stock or Discounts.
- It asks about *all* items in one call. A question for each item would be slow, even without a network.
- Discounts can move its data tomorrow. As long as the answer at the door stays the same, nobody notices.

### Its rules

If one of these is missing, you have folders with nice names, not modules.

1. **Each table has exactly one owner.** Others ask the owner.
2. **Each module has one small door.** Everything else is private, and the compiler or a test enforces it.
3. **No circles.** If Stock needs Sales and Sales needs Stock, one arrow must turn round, for example with an event ("a sale happened").
4. **A machine guards the walls.** A rule on a wiki page isn't a wall.
5. **One release.** All modules go out together. If you can't accept that, you need another shape.

### Its family

These shapes stand in a row, from fewest walls to most.

| Relative | The difference |
|---|---|
| Big ball of mud | One program, no walls; it often starts as a success |
| Layered monolith | Walls between technical jobs, none between business areas |
| **Modular monolith** | Walls between business areas, one release |
| **Service-based** | A few big services, released alone, often one shared database |
| Microservices | Many small services, each with its own data and team ([Chapter 7](#atl-c07)) |
| Distributed monolith | Many services that must be released together; the costs of both |

*Big ball of mud* is the name from a well-known paper by Brian Foote and Joseph Yoder. They're quite kind about it: mud is what you get when a useful system must grow quickly.

Martin Fowler's advice from 2015 fits here: start with a monolith and keep it modular, because the right borders are hard to find early. He also says that his evidence is thin, and that others disagree.

## 3 · The day it went wrong

The change was small, tested and well written.

### Why it looked right

When the program was young, one developer wrote all of it. If he needed an offer in the order screen, he joined the table of offers. It was one line of SQL, it was fast, and he knew each table by heart.

Then three teams grew around the same tables. And the program *does* have doors. There's a class called `DiscountService` with a neat list of functions. New colleagues use it in the first week.

The change of that Thursday came from a good idea too. Finished offers and running offers lay in one slow table. So the Discounts team moved the running ones into a new table, `offer_rules`, and left the finished ones in an archive. All 212 tests of Discounts were green.

### What happened

Watch the first complaint. It doesn't sound like a failure at all.

| Time | Event |
|---|---|
| 17:55 | First release of the week. Purchase Orders has a new order screen, with a larger button |
| 18:40 | Second release. It holds the small change in Discounts |
| 19:00 | The order window opens |
| 19:05 | The first grocers see: *Nothing to order today.* One is pleased and closes early |
| 19:26 | The first phone call. A grocer has four packets of milk left and thinks the program is joking |
| 19:32 | Purchase Orders takes its new screen back. Nothing changes |
| 20:20 | 340 calls. The till, the stock and the khata all work well |
| 21:12 | Someone sees that the table `offers` is empty |
| 21:25 | `offers` is filled again. Orders work |
| 22:00 | The window closes. 744 of 2,480 orders have come in |

So **1,736 shops** got no order in. At six the next morning, a grocer near the bus station lifts his shutter. There's an old woman with a steel can, as every day, and he has nothing to pour into it.

### The war room

They stand around the green door, because it's the only thing in the hall that one can lean on.

```plaintext
#orders-are-empty                                        Thursday, evening

james          20:22  the van leaves the depot at 22:30. what do I tell people?
suresh         20:23  who wakes up when the order screen breaks?
james          20:23  the order team. they're awake. they've taken their screen back
rohan          20:25  any errors in the log?
james          20:26  none. zero. the program is very happy
shweta         20:28  how would we know that "nothing to order" is a lie?
manoj          20:31  on a normal thursday 2,480 orders. now: 0. that's how
rohan          20:34  with microservices, discounts couldn't have broken this
sunita         20:35  what broke?
rohan          20:36  ...we don't know yet
nisha          20:52  who owns the table "offers"?
james          20:53  discounts. of course
nisha          20:54  then why do five modules read it?
nisha          21:12  it's empty. since 18:40
james          21:13  but discounts has a door! we built it ourselves!
sunita         21:14  yes. it's a lovely door
```

Everybody looks at the green door. Somebody takes a hand off it.

### You decide

It's Friday, 10:00. Orders work again. James has bought milk for the worst cases from his own money. The team wants a decision for the next three months.

- **A.** Start the split. Cut the program into seven microservices, and begin with Discounts.
- **B.** Keep one program. Give each table one owner, let others ask through a door, and make the build fail on new holes.
- **C.** Make releases safer. A senior developer approves each database change, and releases happen only in the morning.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** The hidden links don't disappear when you cut. If the new services still share the tables, this Thursday happens again. If they don't, you must build all doors at once, over a network. You'd also pay for seven releases, seven alarms and seven logs, with 14 people.

**B.** This is the best choice. It attacks the hidden links directly, and it can begin on Monday with one module. If you want services later, you need these walls anyway. No step is wasted.

**C.** Morning releases are a good habit, so take that part. But the approver can't see the links either. She'd become the slowest person in the company, and she'd still miss some.

</details>

## 4 · Finding the cause

They know that an empty table stopped the orders. How was that possible?

### Step 1 · Follow one empty order

Nisha takes one shop near the bus station and runs the query behind the order screen.

```sql
SELECT i.name, i.wanted * o.factor - i.on_shelf AS to_order
FROM   items i
JOIN   offers o ON o.item_id = i.id
               AND o.state = 'running'       -- factor 1.0 means "no offer"
WHERE  i.shop_id = 4417
  AND  i.on_shelf < i.wanted * o.factor;
```

With the old data, it answers: milk 56, sugar 8. After 18:40, it answers with **zero rows**.

- The query has an inner join. An item appears only if `offers` has a row for it.
- For years, `offers` had one running row for each item, even with no offer. Purchase Orders relied on that. Discounts never knew.
- Zero rows isn't an error. It's a valid answer to a question that no longer makes sense.

### Step 2 · Ask who else lives in this table

One hidden reader could be bad luck. So they search the code of all modules for every table name, and count.

| Table | Owner | Also read by | Also written by |
|---|---|---|---|
| `offers` | Discounts | Sales, Purchase Orders, Khata, Reports | |
| `items` | Stock | Sales, Purchase Orders, Discounts, Reports | Sales, Suppliers |
| `shops` | Nobody | all seven | Sales, Khata, Suppliers |
| `customers` | Khata | Sales, Discounts, Reports | Sales |

So five modules read `offers`: the owner and four others. Discounts knew about Sales and Khata, and had changed both in the same release. It didn't know about Purchase Orders. Reports would have failed at the end of the month.

Over all 214 tables, they find **57 holes**: 38 where a module reads a foreign table, and 19 where it even writes. Reports has 21 of them alone.

### Step 3 · Lay the five failures on the map

Five changes broke something far away in the last half-year. Rohan checks each one against the list of holes.

| Month | Change in | Broke | Through a hole? |
|---|---|---|---|
| May | Suppliers | Reports | yes, `suppliers` |
| June | Khata | Sales | yes, `customers` |
| July | Stock | Purchase Orders | yes, `items` |
| August | Sales | Khata | no, a wrong setting |
| September | Stock | Reports | yes, `items` |

Four of five came through a hole. With this Thursday it's five of six. He writes it on the poster, between two of the circles.

### Red herring: "Purchase Orders released a new screen at 17:55"

At 19:26 it looks so clear. The order screen is broken, and the order team changed it 90 minutes ago. They take it back at 19:32. It doesn't help, so they think the rollback wasn't complete, and search in their own code until eight.

Manoj puts two lines side by side. Between 17:55 and 18:40, 61 grocers tried the new button early and *saw a list*. After 18:40, nobody did.

- The nearest change in *place* isn't always the cause. Look at the nearest change in *time* to the first bad answer.
- Rolling back first was right. It was cheap, and it answered a question.

### Step 4 · Test the big wish on paper

Rohan still likes the circles. So Sunita gives him the carpenter's pencil. "Draw one order screen with seven services. Manoj will write the prices."

One order screen reads from Stock, Discounts, Suppliers and two tables without an owner. Today that's one query of 12 ms.

| | One program today | Seven services, same links |
|---|---|---|
| Calls over the network | 0 | 9 |
| Time for one screen | 12 ms | 9 calls of about 15 ms, one after the other: 135 ms |
| Things that can be down | 1 program, 1 database | 5 services, 5 databases |
| Would Thursday have happened? | Yes | Yes, if they share tables; as a failed call, if they don't |
| Releases to look after | 1 | 7 |

"135 is fine," says Rohan after a while. "But I've paid for seven of everything, and Thursday is still there."

### The root cause

**The modules read and wrote each other's tables, so every table was a public door, and nobody knew it.** The team that owns a table couldn't change it safely, because it couldn't see who was looking.

- The official door existed, but nothing forced anybody to use it.
- We call such a place a **hole**. There were 57. A small program with 57 holes breaks in the same way as a big one.
- Tests didn't show it, because each team tested its own module.

The green door told them all of this on the first morning. It's a very good door. It just has no wall.

## 5 · The better shape

First see the holes, then close them, and only then think about moving anything out.

### Phase A · Stop the pain

This is done by Friday evening. None of it is beautiful.

| Action | Side effect |
|---|---|
| A database view (a saved query that looks like a table) named `offers` gives the old picture from the new tables | An old shape must be kept alive for some months |
| No table may be renamed, moved or emptied until every table has an owner | Two features wait for three weeks |
| An alarm: fewer than half of the usual orders by 19:20 | It'll ring on some public holidays |
| Releases happen before noon | The team loses its calm mornings |
| James calls 50 of the shops himself | He has no voice on Saturday |

### Phase B · Change the shape

Three of the fourteen developers work on this for nine weeks. The others go on with features.

**1. Put a name tag on every table.** Nisha has waited for this day. She prints 214 small labels, and all three teams stand at the wall. By lunch 197 tables have an owner. The other 17 need a discussion. `shops` has seven friends and no parent, so it gets a small module of its own.

Then the names become real. Each module gets its own schema and its own database user.

```sql
CREATE SCHEMA discounts;
ALTER TABLE public.offer_rules SET SCHEMA discounts;

CREATE ROLE discounts_app LOGIN;
GRANT USAGE ON SCHEMA discounts TO discounts_app;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON ALL TABLES IN SCHEMA discounts TO discounts_app;
-- purchasing_app gets nothing here. That is the wall.
```

- Each module must log in with its own user. While the old shared user still works, there's no wall.
- These rights cover the tables of today. For new tables, set default privileges too.

**2. Build a door that answers a business question.** It doesn't say "give me the offers table". It says what the caller wants to know.

```csharp
// Project Discounts.Contracts: the only one that other modules may reference
public interface IDiscounts
{
    /// Items without an offer are not in the result. The caller must expect that.
    Task<IReadOnlyDictionary<int, Offer>> GetOffersAsync(
        int shopId, IReadOnlyCollection<int> itemIds, DateOnly day, CancellationToken ct);
}

public sealed record Offer(int ItemId, decimal PercentOff, DateOnly LastDay);
```

- The comment writes down the exact promise that was only a habit before.
- Everything else in Discounts is `internal`, so the compiler refuses other callers.

**3. Turn some reads into news.** Reports read 21 foreign tables. So each module announces what happened ("sale finished", "order sent") inside the same program. Reports writes down what it needs in its own tables. Each module saves its news in the same transaction as its change, so a crash can't lose it. The numbers in Reports are now up to a minute old.

**4. Let the number only go down.** They don't close 57 holes at once. They write them into a file, and the build compares. A new hole fails the build. A closed hole must be deleted from the file. That's a ratchet, and the code is in the [section for your own project](#h-use-it-in-your-own-project).

```mermaid
xychart-beta
  title "Holes in the walls, by week"
  x-axis ["Week 0", "Week 2", "Week 4", "Week 6", "Week 9"]
  y-axis "Holes" 0 --> 60
  bar [57, 49, 31, 15, 6]
```

- Six holes stay. All six are in one old month-end report that will be thrown away in spring.
- After week 2 the number falls fast, because Reports moves to its own tables.

**5. Ask who has a *reason* to move out.** After nine weeks, Sunita lets the team vote again. This time each module must show a reason, not a feeling.

| Question | Supplier links | Discounts | Reports |
|---|---|---|---|
| Different load? | Yes, a burst at 21:50 | No | A little |
| Waits for slow outsiders? | Yes, 90 wholesaler systems | No | No |
| Different release rhythm? | Yes, a new format nearly each week | No | No |
| May fail without stopping the till? | Yes | No | Yes |
| Hardly any holes left? | Yes | Yes | No |

Only one part has a reason. The code that talks to the 90 wholesaler systems moves into its own service, with its own tables and a queue in front. Orders are saved first and sent after. If the write and the message must not get separated, read about the [outbox](#messaging-outbox/h-the-insight-make-it-one-write).

> **Wait, why this?** If walls are so good, why not make them of *network*? Then nobody can cheat.
>
> A network is a very strong wall, that's true. It's the better choice when teams must release alone, or when parts need different machines. But it also takes away simple transactions and quick calls, and it adds failures that didn't exist before. Moving a wrong wall inside one program often takes days. Moving it between two services can take months. So find the right place first, while walls are still cheap.

### The design after

This is Kirana Cart in January. It's two deployables, not seven.

```mermaid
flowchart TD
  shop["6,200 shops"] --> app
  subgraph app["One program, walls inside"]
    a["Sales and Khata"]
    b["Stock and Discounts"]
    c["Purchase Orders"]
    r["Reports<br/>own copy of data"]
  end
  app --> db[("One database<br/>one schema per module")]
  c --> q["Queue"]
  q --> sup["Supplier links<br/>own service, own tables"]
  sup --> w["90 wholesalers"]
```

- If a wholesaler is slow, the queue grows and the till doesn't notice.

### Did it work?

James compares the half-year before with the three months since that Thursday.

| Measure | Before | After |
|---|---|---|
| Holes | 57 | 6 |
| Far-away failures | 6 in 6 months | 1 in 3 months |
| Evening orders that didn't arrive | 1,736 on the bad day | 0 |
| Changes that need more than one team | 41 of 126, or 33% | 9 of 64, or 14% |
| Build and tests | 22 minutes | 16 minutes, as untouched modules are skipped |

The one failure came through one of the six open holes. Nobody was surprised.

Here's what got worse.

- The big month report takes 1.9 seconds, not 0.8. It has to add up its own copy first.
- A new link between modules takes half a day of talking. That was the plan, but it annoys people on Fridays.
- One sale that changes Stock *and* Khata still uses one transaction over two schemas. They allow it, with a special database user for this one job. They write it down, and know that it ties these two together.
- The second deployable needs its own alarm, log and release. Suresh asks who wakes up for it.

## 6 · Same shape, five other places

A wall inside a program is cheap. The five cases show how much wall you need, and what it's made of.

### Scenario 1 · Travel: a bus ticket start-up

Five developers sell bus tickets for 60 small bus companies. The business has changed its shape twice this year: first tickets, then parcels, and now seats for wedding groups. They release six times a day.

**Why the shape fits.** With five people, one program and one release is a gift. Modules named Trips, Bookings, Money and Partners give order without cost. When an idea dies, they delete one folder and one schema.

**What you change.** Be softer. Use one database user and only the test in the build. Expect to move the borders each quarter, because nobody knows the business yet.

**What to watch.** The Bookings module grows, because everything touches a booking. When it's bigger than all the others together, look for a second business idea inside.

### Scenario 2 · Health: a chain of laboratories

A chain of 30 laboratories has one program for appointments, samples, results and bills. Twelve developers work on it. An auditor asks one question: "Can the person who writes the bill see the result of a test?"

**Why the shape fits.** The answer must come from a wall, not from a promise. The module Results has its own schema, its own user and a door that says only "ready" or "not ready" to the others. The billing code has no right to read more.

**What you change.** Walls become a security tool. Add a log of each read in Results, and separate keys for its data. One server is fine, if the rights are strict.

**What to watch.** Backups and exports. A copy of the whole database has no walls.

### Scenario 3 · Public service: one city, six big services

A city of 900,000 people has water bills, property tax, waste, parks, complaints and building permits. Four suppliers build the parts. Each has its own contract and its own release days.

**Why the shape fits.** This is a place for **service-based**. Four companies can't share one release. But 40 small services would be too much for the city's three operators. So there are six big services on one database server. Each has its own area, and all share one small list of addresses.

**What you change.** The list of addresses becomes a service with an owner, and the others may only read it.

**What to watch.** The shared server. One supplier's heavy night report can slow the tax payments in the morning. Give each area limits, and move the reports to a read copy.

### Scenario 4 · Open source: learning software for schools

A group of volunteers writes learning software. 4,000 schools install it themselves, often on one old server under a teacher's desk. About 25 people send code regularly, and 300 have done it once.

**Why the shape fits.** The person who installs it is a teacher with a free Saturday. One program and one database is the most that you can ask of her. Modules let volunteers work on Quiz or Marks without knowing the rest.

**What you change.** The doors must be stable, because outsiders write add-ons against them. Version them, and warn one release before you remove something. That's half a step towards [plug-ins](#atl-c05).

**What to watch.** Kind strangers make holes. A test in the build says no in a friendly way, at once, and no volunteer has to be the strict one.

### Scenario 5 · Media: the video house with seventeen teams

A video platform has 140 developers in 17 teams, and one program with excellent walls. It has no holes, and all its tests are green. A release takes place each Tuesday, and 17 teams wait in line. Last month one team's memory problem took back the work of the other sixteen.

**Why it looks right.** The walls work. Everybody knows the doors. Each fault so far was inside one module.

**Why it's wrong here.** The trouble isn't in the code any more. It's in the **shared release and the shared process**. No inner wall can stop memory, or a calendar. And changing video files needs quite different machines from showing a page.

**The better choice.** Move out the parts with a reason, one by one: video conversion first, then the two teams that release most often. The good doors make this easy. After that, [microservices](#atl-c07) for some areas are fair.

## 7 · A new page in the Atlas

**Friday, 15 January, 16:30. Rajkot.**

It's kite season, and the roof is full of developers. Downstairs, the hall looks different.

The green door is still in the middle. But now there's a row of low bookshelves on its left, and another row on its right. They reach as far as the two windows. To go from the Orders desks to the Discounts desks, you have to walk through the door.

"It was the team's idea," says James. "Shelves, not bricks. We can move them if we've put them in the wrong place."

He knocks, opens, and comes through. Behind him comes a developer with tea. She knocks too.

On the train home, Rohan has the Atlas on his knees. "So, monolith or microservices?" he says. "It de..." He stops and looks around. Suresh has brought the jar. It's wrapped in a towel, in his bag.

"It depends on *who has to wait for whom*," says Rohan quickly. "If the teams can release together, one house with walls. If one part has its own load, its own rhythm or slow outsiders, that part may move out. And if there are no walls yet, then it doesn't matter. First walls."

Suresh pushes the jar back under the towel. He looks a little proud.

This is the new page.

> **The house with inner walls.** One program, one door for each module, one owner for each table.
> *Fits:* one to four teams that can share a release day.
> *Costs:* time to talk before each new door, and a machine that says no.
> *Next door:* a few big services, when some parts have a reason to live alone.
> *Remember:* a door without a wall is furniture.

Under the text, Sunita draws the green door with her carpenter's pencil. Then she draws one line to the left and one to the right.

At the next station the phone rings. A woman speaks very quietly, as if she didn't want to wake something. Her company makes billing software for 9,000 shop computers. "We let other people add small parts to it," she says. "It was a wonderful idea. Now there are 64 of them, and one of them draws a lemon on the bill."

**→ Next: [Chapter 5 · The plug-in that ate the shop](#atl-c05)**

## When to choose it, and when not

Mark the column that sounds like your own week.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| Size | 3 to 40 developers | 17 teams in one release: microservices, for some areas |
| Release | Everybody can share one release day | Suppliers or teams with their own days: service-based |
| Load | All parts grow together | One part has 50 times the load: move out that part |
| Business borders | Still moving | Clear and quiet for a year: services are possible |
| Failures | A short restart is acceptable | One part must live when another dies: service-based or [cells](#atl-c10) |
| Operations | One or two people look after everything | A platform team exists: more services are possible |

You've outgrown the modular monolith when you see these signs.

- Teams with no shared work wait for each other's release, week after week.
- One module decides the size of all machines.
- One module's fault stops the others, more than once in a quarter.

The next step is small. Move out **one** part, the one with the best reason, and measure for three months. Then ask again.

## Use it in your own project

You can do the first four lines on Monday, before lunch.

- [ ] List your modules by business area. If the list says "helpers" and "common", start again.
- [ ] List all tables, and write one owner on each. Mark those that nobody wants.
- [ ] Count your holes with the script below.
- [ ] Lay your last five far-away failures on that list. How many came through a hole?
- [ ] Put the holes into a file and let the build refuse new ones.
- [ ] Close the holes of one table that changes often.

This ADR is ready to copy.

```markdown
# ADR 007: One program with inner walls, no split for now

Status: accepted, 12 October 2026
Decided by: the three team leads and the founder

## Context
14 developers, 7 modules, 214 tables in one area, 57 cross-module accesses.
5 of the last 6 far-away failures came through such an access.
The team voted for microservices. That would keep the hidden links.

## Decision
We keep one deployable. Each table has one owner, each module one contract.
Schemas, database users and a build check guard the walls.
A part moves out only with a reason: load, rhythm, slow outsiders or failure.

## Consequences
Good: teams can change their own tables. No network between modules.
Bad: one release for all. A memory fault in one module still hurts everybody.
Bad: reports work on a copy that can be one minute old.

## When we look again
If teams wait for a release more than twice a month, or we pass 40 developers.
```

This is the fitness function, the small check that guards the shape. It counts holes and compares them with the list.

```python
# walls.py: run it in the build
import re
import sys
from pathlib import Path

MODULES = {"sales", "stock", "purchasing", "discounts",
           "suppliers", "khata", "reports", "shops"}
TABLE = re.compile(r"\b(?:from|join|into|update)\s+(\w+)\.(\w+)", re.I)


def holes(root: str) -> set:
    found = set()
    for file in Path(root).rglob("*"):
        if file.suffix not in {".sql", ".cs"}:
            continue
        home = file.relative_to(root).parts[0]
        for schema, table in TABLE.findall(file.read_text()):
            if schema.lower() in MODULES and schema.lower() != home:
                found.add(f"{home} -> {schema.lower()}.{table.lower()}")
    return found


if __name__ == "__main__":
    known = set(Path("known_holes.txt").read_text().splitlines())
    now = holes("app")
    for hole in sorted(now - known):
        print("NEW HOLE:", hole)
    for hole in sorted(known - now):
        print("closed, delete this line from the list:", hole)
    sys.exit(1 if now != known else 0)
```

- It needs a schema name before each table. Until you have schemas, search each module for the table names of the others.
- It reads SQL as text, so it misses queries that a library builds. The database rights catch those.
- Tools can't tell you if a wall stands in the *right* place. Shopify learned this with its own tool, Packwerk: running one part alone showed them more than the tool's score.

These tools do parts of the job. Check the current docs before you decide.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Run one program | App Service or Container Apps | A container on any host | One virtual machine and a copy |
| Guard the code walls | Tests in Azure Pipelines | NetArchTest, ArchUnit, Spring Modulith, import-linter | Separate projects with `internal` |
| Guard the data walls | Azure Database for PostgreSQL with a role per module | PostgreSQL schemas and roles | A naming rule and the script above |
| Talk to the part that moved out | Azure Service Bus | RabbitMQ | A table that a job reads each minute |

> **Why App Service, and not Kubernetes?** The answer of this chapter is one program with good walls inside. One program needs one plan and a slot for the two releases a week. AKS is made for many services, and its upgrades alone would take time from 14 developers. **I'd change when** many parts have moved out and each one needs its own size and its own release day. [Duel in detail](#why-app-service/h-app-service-or-kubernetes-aks)

> **Why Service Bus, and not a table in SQL Server?** The part for the 90 wholesalers has its own tables now. A shared job table would be a new hole in the wall. Service Bus stands between the two, and it puts an order aside after 10 failed tries. The table is honest and cheap, though. **I'd change when** sender and worker share one database and handle some thousand jobs a day. [Duel in detail](#why-messaging/h-service-bus-or-a-table-in-sql-server)

## In plain English

Think of a house with four families and one kitchen. Everybody is friendly, so nobody has a shelf. You need salt, you take salt.

One day, the family from the first floor moves its rice into a bigger tin and puts it under the bed. It's *their* rice, and it's a good tin. That evening, two other families have no dinner. They'd been using this rice for years. Nobody had ever said so.

Some want to build four separate houses. That would work. But then each family needs its own stove, its own gas and its own road, and borrowing one onion means putting on shoes.

So they try something smaller. Each family gets a shelf with a name. If you need rice, you ask. It takes one minute longer. And now a family can move its own rice without spoiling anybody's evening.

**Where this example doesn't fit.** People notice when a hand reaches into their shelf. A program doesn't, so you need a lock or a test. And data can be copied, so the reports family can keep its own small tin, if a slightly old number is good enough.

## How to use this in an interview

"Monolith or microservices?" comes up in nearly every architecture interview. These points show that you've lived with both.

- "First I ask where the coupling is. If modules share tables, a split only puts a network between them."
- "I can measure it. I count how often a module touches a foreign table, and I let that number only go down."
- "I give a part its own service for a reason: load, release rhythm, slow outsiders, or a different need to stay up."
- "Between one program and many services there's a middle: a few big services. A company of 20 to 60 developers may never need more."
- "The weak side of a modular monolith is the shared process and the shared release. I say it before you do."

The table shows the difference between a slogan and an answer.

| Red flag | Strong answer |
|---|---|
| "Monoliths don't scale" | "You can run several copies. What doesn't scale is many teams with one release" |
| "Microservices force good borders" | "They make wrong borders expensive. I find the borders first" |
| "We have modules, look at the folders" | "Our build fails when a module touches a foreign table" |
| "A shared database is always wrong" | "It's a trade. With owners and rights per schema, it's fine for a few big services" |

**A follow-up question:** "One action must change data in two modules. How do you do it?"

**A good answer:** "First I ask if the border is right. If two parts always change together, maybe they're one module. If not, I have two options. I can use one transaction and write down that these two modules are tied. Or I save the first change with an event, and the second module follows a moment later. I choose the first when a wrong moment in between would cost money."

## Check your understanding

Try to answer before you open the box.

1. The order query gave no error. Why did it give a wrong answer?

<details><summary>Answer</summary>

It used an inner join with a table of another module. After the change that table was empty, so the join found nothing. "Zero rows" is a normal result for a database. The query relied on a habit of Discounts, not on a promise.

</details>

2. **Which shape would you pick, and why?** Eight developers build booking software for dentists. All parts have similar load. The rules change each month.

<details><summary>Answer</summary>

A modular monolith. There's one team, no part with a special load, and borders that may still move. Give each module its door and its tables from the start.

</details>

3. Kirana Cart had a class called `DiscountService`. Why wasn't that a wall?

<details><summary>Answer</summary>

Nothing stopped anybody from going around it. A wall needs a force: the compiler, database rights or a failing build. Without that, a contract is only good advice.

</details>

4. **Which shape would you pick, and why?** An insurance company has 45 developers in five teams. Claims, policies and payments have different release days. All of them need strong transactions inside their area.

<details><summary>Answer</summary>

Service-based: about five big services, one for each team's area. Teams release alone, and most transactions stay inside one service. They can share a database server with a separate area for each. Many small services would break the transactions apart and add little.

</details>

5. Why is a file with 57 known holes better than a rule "no holes from today"?

<details><summary>Answer</summary>

A strict rule would fail the build at once, and somebody would switch it off by the evening. The file accepts today's state, refuses new holes, and shows progress. The number can only go down.

</details>

6. **Which shape would you pick, and why?** A shop system has nine modules with good walls. One of them makes 3D pictures of furniture. It needs special graphics machines for two hours a day.

<details><summary>Answer</summary>

Keep the modular monolith for eight modules, and move the picture part into its own worker behind a queue. It has a clear reason: other machines and a different load. The other eight have none.

</details>

7. What's the danger of the shared database in a service-based shape, and how do you make it smaller?

<details><summary>Answer</summary>

One table change can break several services, and one heavy query can slow all of them. Give each service its own schema and user. Keep the shared part small, with one owner. Watch the load for each service, and give limits.

</details>

8. After the change, reports are up to a minute old. How would you decide if that's acceptable?

<details><summary>Answer</summary>

Ask who uses the number and what they do with it. For a monthly report, a minute means nothing. For "may this customer buy on credit?", it can be wrong, so that question goes to the owner's door. Write the age next to the number on the screen.

</details>

## Key takeaways

- **A door without a wall is furniture.** A contract needs a compiler, a database right or a test that enforces it.
- When modules share tables, every table is a public door. You can't change what you can't see being used.
- The size of a program doesn't break far-away parts. Hidden links do.
- Count the holes, write them down, and let the number only go down.
- Splitting into services doesn't remove hidden links. It puts a network between them.
- A part may move out when it has a reason: load, release rhythm, slow outsiders, or a different need to stay up.
- Between one program and many small services stands service-based: a few big ones. You may never need another step.

## What next?

Now the parts have walls. In the next chapter, strangers are allowed to build parts too: [Chapter 5 · The plug-in that ate the shop](#atl-c05).

These pages go deeper:

- [A module's public contract in C#](#dp-modular-monolith-ddd/h-a-module-s-public-contract)
- [Finding the border: seven tests](#dp-modular-monolith-ddd/h-finding-the-boundary-seven-tests)
- [Which module should move out first?](#services-breaking-monolith/h-step-3-decide-which-module-to-extract-first)
- [Step 6: when not to use microservices](#services-breaking-monolith/h-step-6-know-when-not-to-use-microservices)

Two questions for your team:

1. Which of our tables is read by the most modules, and does its owner know?
2. Which of our doors do people walk around?

The map of all shapes is on the [Atlas overview](#atl-story).

## Sources

- Martin Fowler, Monolith first (2015): https://martinfowler.com/bliki/MonolithFirst.html
- Mark Richards and Neal Ford, service-based architecture, chapter 13 of the first edition: https://www.oreilly.com/library/view/fundamentals-of-software/9781492043447/ch13.html
- Fundamentals of Software Architecture, second edition (2025): https://nealford.com/books/SAF2e.html
- Brian Foote and Joseph Yoder, Big ball of mud: http://www.laputan.org/mud/
- Shopify, A Packwerk retrospective: https://shopify.engineering/a-packwerk-retrospective
- Kamil Grzybek, Modular monolith, a primer: https://www.kamilgrzybek.com/blog/posts/modular-monolith-primer
- Spring Modulith, verifying the module structure: https://docs.spring.io/spring-modulith/reference/verification.html
- PostgreSQL, schemas: https://www.postgresql.org/docs/current/ddl-schemas.html
- Chris Richardson, Shared database: https://microservices.io/patterns/data/shared-database.html
