---
title: Musafir Stays · Ch 7 · Forty services, eleven people
track: The Architecture Atlas
date: 2026-12-23
summary: A hotel booking company wants to add one small fee. It takes 19 days, six releases and a full evening. And why does nobody in this office drink tea?
guess: B
decide: B
---

A company of 11 engineers runs 40 small services, and each new feature needs six of them at the same time. This chapter teaches microservices honestly: what they are, what they cost, where to cut, and when they're really the right choice. It also has a cupboard with six locks.

## Learning objectives

After reading this page, you'll be able to:

- Explain microservices, SOA and the distributed monolith, and see which one you really have.
- Find good service boundaries with facts from your own release history.
- Work out what each extra service costs in time, delay and uptime.
- Merge services back safely, one part at a time, without stopping the business.
- Say when microservices are the right choice, and give the reasons.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Musafir Stays has 40 services. A small feature, a fee for early check-in, needs six of them released together. One evening the third release fails. For 38 minutes, guests can't book.

People blame the network, or the small team. But the release history shows the cause. **The services were cut by kind of technical work, not by part of the business.** Each part, such as Booking, became five services: one for the web interface, one for checks, one for rules, one for data and one for night jobs. So each change must cross all of them.

This is a **distributed monolith**: many services that can only move together.

The team merges what always changes together. Forty services become four: one well-divided program, and three real services that have their own reason to be alone. A feature now takes 6 days, not 19.

This card sums up the shape.

| Card | Microservices |
|---|---|
| What it is | Many small programs, each with one part of the business, its own data and its own release |
| Best for | Several teams that want to change and release without waiting for each other |
| Avoid it when | One or two teams, a new product, or parts whose limits aren't clear yet |
| Team it suits | From about 4 teams, with someone who looks after the shared platform |
| Where it runs | Containers on a platform with automatic releases, logs, traces and alerts |
| Hard part | Cutting in the right place, and data that belongs to more than one part |
| First sign you've outgrown it | You need a map to find a service, and groups of services always move together |
| Simple to build | 1 of 5 |
| Easy to change | 4 of 5 |
| Easy to test | 3 of 5 |
| Grows with load | 5 of 5 |
| Stays up | 4 of 5 |
| Fast for the user | 2 of 5 |
| Low cost | 1 of 5 |

The marks are the team's own judgement for a normal case, and for services that are cut well. 1 is weak and 5 is strong.

> **Related tracks:** [Microservices on Azure, step by step](#arch-microservices) · [Breaking a monolith](#services-breaking-monolith) · [Modular monolith and bounded contexts](#dp-modular-monolith-ddd) · [The house with inner walls](#atl-c04)

## Words you need

These words help you to talk about services without a fight.

| Word | Simple meaning |
|---|---|
| Service | A program that runs alone and talks to others over the network |
| Microservice | A small service that owns one part of the business, its data and its release |
| Monolith | One program with all parts inside; it can be tidy or untidy |
| Distributed monolith | Many services that must be changed and released together |
| SOA | Service-oriented architecture: larger shared services for a whole company |
| Boundary | The line that says what's inside a service and what isn't |
| Bounded context | A part of the business where each word has one meaning |
| Cohesion | Things that belong together are together |
| Coupling | How much a change here forces a change there |
| Co-change | Two things that are often changed for the same reason, at the same time |
| Contract | The promise a service makes: these questions, these answers |
| Microservice premium | The extra price in work and risk that you pay for having many services |
| Lead time | The days from "let's do it" to "guests can use it" |

## 1 · The client at the door

**Tuesday, 11:00. A former guest house in Indore, first floor. The office of Musafir Stays.**

A *musafir* is a traveller. Sunita, Nisha and Rohan have travelled for four hours, and they would like some tea.

"Of course," says Lisa, the CTO. She puts a ring of keys on the table. It sounds as if a kitchen fell down the stairs. There are forty keys on it.

The tea is in a cupboard, and the cupboard has six locks.

"This was a guest house," she says. "Six families shared this kitchen. Each of them put its own lock on the tea. The families have gone, but the locks are still here. So for tea, we need six keys."

"Which six?" asks Rohan.

"That's why I carry all forty."

She tries the first key. Sunita looks at the cupboard for a long time, with her head a little to one side, as if somebody had told her a secret.

While the keys go in and out, Lisa tells the story. Three years ago, a consultant came for a week and drew a beautiful picture. "Every service should do one thing," he said. They followed the picture carefully. Now 1,100 hotels use Musafir Stays, and the code is clean, and nothing moves.

"This month we wanted one small feature," she says. "Early check-in for a fee. A guest arrives at eight, pays 300 rupees, and gets the room. Our competitor did it in a week."

"And you?"

"Today is day 17. It goes out on Thursday, so that's 19 days. Four of them were programming. For us, that's normal."

Nisha writes down the numbers, with a name tag on each one.

| Metric | Value |
|---|---|
| Services | **40** |
| Engineers | **11**, so 3.6 services for each person |
| Hotels and bookings | 1,100 hotels, about 3,200 bookings a day |
| Busiest hour | 300 bookings; 45 requests a second for all pages |
| Features in the last six months | 60 |
| Services changed for one feature | **6.0** on average |
| Lead time of a feature | **19 days** in the middle, of which 4 are programming |
| Releases | 8 evenings a month, always several services together |
| Booking page | 14 calls between services, 580 ms |

"45 requests a second," says Sunita. "My nephew's old laptop can do that." She says it very kindly.

Together they turn the wishes into sentences that can be tested. In the evening, Shweta checks each of them on the phone. "How will we know?" she asks four times.

| When... | the system must... | measured by... |
|---|---|---|
| a price rule changes on a normal day | bring it to guests quickly | lead time of 7 days or less, for half of all features |
| the Reviews part is broken | still take bookings | no failed booking because of Reviews |
| a guest opens the booking page | show the price fast | 95 of 100 pages in under 400 ms |
| a new version makes trouble | go back to the old one | 10 minutes, by one person, in the daytime |

At 11:25 the sixth lock opens. The cupboard contains tea, and one more key.

**Your guess.** Forty small, clean services, and each feature still needs six of them on the same evening. Why?

- **A.** The network between the services is slow and shaky, so the calls and the releases often fail.
- **B.** The services were cut by kind of technical work, so each part of the business lies in many of them.
- **C.** Eleven people are too few for forty services, so nobody has the time to know them all well.

## 2 · The shape, drawn slowly

Before you judge the shape, look at it at its best. This is how microservices are meant to be.

```mermaid
flowchart TD
  guest["Guest's phone"]
  gate["Gateway<br/>one front door"]
  search["Search service<br/>team Find"]
  book["Booking service<br/>team Stay"]
  pay["Payment service<br/>team Money"]
  dbs[("Search data")]
  dbb[("Booking data")]
  dbp[("Payment data")]
  bus["Message bus<br/>BookingConfirmed"]
  msg["Message service<br/>team Stay"]
  guest --> gate
  gate --> search --> dbs
  gate --> book --> dbb
  book --> pay --> dbp
  book -- "tells everybody" --> bus
  bus --> msg
  bus --> search
```

- **Each service is one part of the business.** You can explain it to a hotel owner: finding, booking, paying.
- **Each service has its own data.** Nobody else reads its tables. If you want to know something, you ask.
- **The gateway** is the front door. It knows who's calling and sends them to the right service.
- **The message bus** carries news. Booking says "confirmed" once, and whoever is interested listens.
- **Each service has a team**, and the team can release it on a Tuesday at noon, alone.

The last point is the real reason for the shape. **Microservices are mostly a way to organise people.** The small programs are only the visible part.

### One request, step by step

A guest books a room. See how few calls are needed when the cut is right.

```mermaid
sequenceDiagram
  participant G as Guest
  participant W as Gateway
  participant B as Booking
  participant P as Payment
  participant M as Bus
  participant T as Messages
  G->>W: Book room 12, two nights
  W->>B: Book
  B->>B: Check room, work out price, hold room
  B->>P: Take 3,900 rupees
  P-->>B: Paid
  B->>M: BookingConfirmed
  B-->>W: Booked
  W-->>G: Booked, see you on Friday
  M->>T: BookingConfirmed
  T->>G: Message with the address
```

- Booking makes one call and waits for it: payment. It has to know the answer.
- The message to the guest comes later. If Messages is down, the booking is still safe.
- Room, price and booking are in *one* service, because a booking needs all three at the same moment.

### Its rules

A system isn't made of microservices because its programs are small. It needs these five rules.

1. **One service, one part of the business.** The name is a word that a customer understands.
2. **One owner.** One team changes it, releases it, and wakes up when it breaks.
3. **Its data is private.** Others use the contract, never the tables.
4. **It can be released alone.** If two services must go out together, they're one service with a wall in the wrong place.
5. **It expects others to be away.** Each call has a time limit and a plan for "no answer".

Rule 4 is the best test. You can check it tomorrow, with your own release history.

### Its family

These are the relatives. People often mix up their names.

| Relative | The difference in one line |
|---|---|
| Modular monolith | The same business parts, but inside one program; calls are safe and fast, releases are shared |
| Service-based | 4 to 12 large services, often with one shared database; most of the freedom for less of the price |
| SOA (service-oriented) | Shared services for the whole company, such as "customer"; aims at re-use, and often has a central bus |
| Self-contained systems | Each part has its own screens too, and hardly calls the others |
| Nanoservices | Services so small that the network does more work than the code |
| **Distributed monolith** | Looks like microservices, moves like a monolith: the price of both, the benefit of neither |

SOA says "use the same thing everywhere". Microservices say "let each team move alone", and accept a little repetition for it.

### What the price is made of

Martin Fowler calls it the **microservice premium**: extra cost and risk that you pay before you get anything back. Here's what's inside, in Manoj's numbers for this client.

| Price | The sum | Result |
|---|---|---|
| Upkeep: updates, certificates, alerts, logs | 40 services × 6 hours a month | 240 hours, of 1,650 that the team has: 15% |
| Waiting on the network | 14 calls × 35 ms, one after another | 490 of the 580 ms |
| More things that can be down | 14 services in a row, each up 99.9% of the time | 0.999¹⁴ = 98.6%, about 10 hours a month |
| Data in many places | One answer needs several services | More code, and answers that don't quite agree |

Large companies pay this gladly, because the alternative is 300 people in one line. So ask: **what do we get for it?**

## 3 · The day it went wrong

It's Thursday, the evening before a long weekend. At Musafir Stays, that's the busiest hour of the month. It's also release evening.

### Why it looked right

The consultant's picture had a good idea in it: *separate things that are different*. So the code was cut like a cake with layers. For each of the eight business parts, there were five services.

| Business part | api | checks | rules | data | jobs |
|---|---|---|---|---|---|
| Rooms | rooms-api | rooms-checks | rooms-rules | rooms-data | rooms-jobs |
| Prices | prices-api | prices-checks | prices-rules | prices-data | prices-jobs |
| Booking | booking-api | booking-checks | booking-rules | booking-data | booking-jobs |
| Guests, Reviews, Search, Payments, Messages | 5 more | 5 more | 5 more | 5 more | 5 more |

That's 8 × 5 = **40** services.

Each service was small, tidy and easy to read. A new colleague understood one in an hour. In the first year, there were six features, and it worked. It's the same cut that many good teams use *inside* a program. Only here, each cut became a network call and a separate release.

### What happened

The feature "early check-in" touches six services. There's a list on paper that says in which order they must go out.

| Time | Event |
|---|---|
| 19:00 | Release evening starts. Six people, one list |
| 19:09 | prices-data is live, with a new column for extra fees |
| 19:22 | prices-rules is live. Its answer has a new form: room price and extras, no longer one number |
| 19:31 | booking-data fails. Its database change waits for a table that's busy with weekend bookings |
| 19:33 | The team sees it: since 19:22, **all bookings fail**. The old booking-rules can't read the new price |
| 19:40 | A hotel in Ujjain calls. Its guests stand at the desk with their phones |
| 19:47 | The team tries to go on. booking-data fails again |
| 20:00 | prices-rules goes back to the old version. Bookings work again |
| 20:35 | A new list on paper: in which order must the rest go back? |

From 19:22 to 20:00, that's **38 minutes**. 300 bookings come in such an hour, so about 190 attempts failed.

### The war room

Lisa is in the office kitchen, because the signal is good there.

```plaintext
#release-thursday                                      Thursday

lisa        19:33  bookings are red. all of them
suresh      19:34  which box is broken?
lisa        19:34  none. every box says "healthy"
rohan       19:36  booking-rules asks for a number and gets a small list
suresh      19:37  can we send booking-rules forward?
lisa        19:38  it needs booking-data. and booking-data is stuck
rohan       19:39  then prices-rules back?
lisa        19:41  then prices-data must go back too. maybe. it's on the paper
shweta      19:43  where's the paper?
lisa        19:43  our tester has it. she's on the stairs, for the signal
nisha       19:46  six services, and none of them can go alone. forward or back
sunita      19:52  Lisa, where are you standing?
lisa        19:52  in the kitchen. why?
sunita      19:53  look at the cupboard
lisa        19:58  oh
```

### You decide

It's Friday, 10:00. The board has heard about the 38 minutes. It asks for one plan.

- **A.** Buy a release tool that sends all six services out together, in the right order, and takes them all back if one fails.
- **B.** Stop making new services. Find out what always changes together, and put it back into one program, part by part.
- **C.** Stop all features for six months, and write one new, clean program from the beginning, with the knowledge of today.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** Thursday evenings get calmer, and that's worth something. But now it's official: 40 services move as one. You pay for the freedom of microservices, and you've just bought a tool that takes it away. The feature still crosses six services, with six reviews and six test runs.

**B.** This is the best choice. Each merged part helps at once, and you can stop after any of them. The old code is kept, since most of it's fine. You need patience: for some weeks, there are two ways to call the same thing.

**C.** It feels clean. But for six months, the hotels get nothing, and the competitor doesn't wait. The old code also knows a thousand small things that nobody remembers. The new program will learn them again, one angry phone call after another.

</details>

## 4 · Finding the cause

The team stays in Indore for two more days, and asks the history.

### Step 1 · What changes together?

Each feature has a ticket number, and each release names its ticket. So one query shows which services always travel together.

```sql
WITH touched AS (
  SELECT DISTINCT ticket, service FROM releases
  WHERE released_at >= DATE '2025-11-01'
)
SELECT a.service, b.service AS partner, count(*) AS together
FROM   touched a
JOIN   touched b ON a.ticket = b.ticket AND a.service < b.service
GROUP  BY a.service, b.service
ORDER  BY together DESC;
```

These are some of the rows, with a second count beside them: how often was the first service changed at all?

| Service | Partner | Together | Changes of the first |
|---|---|---|---|
| booking-data | booking-rules | 24 | 25 |
| booking-api | booking-data | 23 | 24 |
| booking-api | booking-rules | 23 | 24 |
| prices-data | prices-rules | 19 | 20 |
| rooms-data | rooms-rules | 17 | 18 |
| messages-rules | search-rules | 1 | 9 |

The first five rows are the same story. When a rule changes, its data and its web interface change too, nearly every time. **What always changes together belongs together.** The last row shows what independence looks like.

Of the 60 features, 51 touched the api, the rules and the data of the same business part.

### Step 2 · Follow one page

Rohan opens the trace of a booking page. A **trace** shows each call of one request, and how long it took.

```plaintext
GET /book/hotel-88/room-12                               580 ms
 booking-api
  > booking-checks                    35 ms   "is the date a date?"
  > booking-rules                     35 ms
     > booking-data                   35 ms   reads 1 row
     > prices-api                     35 ms   passes it on
        > prices-checks               35 ms   "is the date a date?"
        > prices-rules                35 ms   the real work: 20 ms
           > prices-data              35 ms   reads 3 rows
     > rooms-api                      35 ms   passes it on
     ... and six more
 14 calls, 490 ms on the way, 90 ms of work
```

- Nine of the 14 services only pass the data on, or check the same date again.
- The page is slow because it travels, not because it thinks.

### Step 3 · Who owns this table?

Nisha walks around with her name tags. She wants to give each of the 62 tables one owner. After an hour she comes back with half of the tags still in her hand.

All eight data services use the same database. Seventeen tables are written by more than one service. `room_nights`, the most important table of the company, is written by four.

"So if somebody changes this column, who must know?" she asks.

Three people answer at once, with three different lists.

### Step 4 · Ask what a service is called

Sunita does a small test. She reads out ten service names to the lady at the reception, who has worked with hotels for 20 years.

"Payments?" "Yes, I know what that is." "Reviews?" "Of course." "Booking-checks?" "Is that when you check the booking?" "Rooms-data?" "I'm sorry, dear."

When nobody in the business can say what a service does, it was probably cut by technology.

### Red herring: "We need ten more engineers"

The board has already found money for this. And 3.6 services for each person really is a lot. More hands, one owner for each service, no more waiting. It sounds right.

But Musafir Stays was larger once. Two years ago, 17 people worked there. Shweta looks up the lead time of that year. It was **21 days**, two days *more* than now.

With 17 people, there were more meetings before each release evening, because more people held a key. A person can own a service. But no person can make six services move alone. **Ruled out** as the cause.

To be fair, the number isn't harmless. Forty services are too many for 11 people, even if they're cut well. But if you cut them wrongly, 100 people will wait too.

### The root cause

**It's a distributed monolith. The services were cut by technical layer, not by part of the business.**

- One business part, such as Booking, lay in five services. So each change of a rule crossed api, checks, rules and data.
- The parts shared tables. So even services with different names had to agree about each column.
- The contracts were made for one caller. When prices-rules changed its answer, booking-rules broke in the same minute.

The network didn't cause this, and neither did the people. They made each service small and clean, as the picture asked. But a boundary isn't good because it's tidy. **It's good when a change stays on one side of it.**

It's the tea cupboard. Each lock is a good lock. Six good locks on one cupboard mean that nobody drinks tea.

## 5 · The better shape

Musafir Stays doesn't need more locks or better keys. It needs to ask, for each lock: who's this for?

### Phase A · Stop the pain

These steps are done in the first week. They don't change the shape, they only make Thursdays less dangerous.

| Action | Side effect |
|---|---|
| No new services until the merge is done | One nice idea must wait |
| Contracts may only grow: add a new field, keep the old one until nobody reads it | Old and new fields live side by side for some weeks |
| New features sit behind a switch that's off at release time | Somebody must delete the switches later |
| Release in the morning, never before a long weekend | The team's favourite excuse for pizza is gone |
| Give the 17 shared tables one owner each, on paper for now | Some long talks about `room_nights` |

The second line alone would have saved that Thursday. If prices-rules had sent the old number *and* the new list, booking-rules wouldn't have noticed anything.

### Phase B · Change the shape

This takes 14 weeks. The team never stops all features, but it ships only five a month in that time, not ten.

**1. Draw the walls where the words change.**

The team takes the eight business parts, and asks for each pair: do they change for the same reason? Do they need each other's data in the same moment? Rooms, Prices and Booking do. If a room is booked, its price is fixed and its night is gone, all in one step.

The [deep page on bounded contexts](#dp-modular-monolith-ddd/h-finding-the-boundary-seven-tests) has seven tests for this.

**2. Ask each part: do you deserve to live alone?**

Being a different part isn't enough. A part can also be a **module**: a room with walls inside the same house. To become a service, it needs a reason that's worth the premium.

| Question | Search | Payments | Messages | Rooms, Prices, Booking, Guests, Reviews |
|---|---|---|---|---|
| Does it need to grow much more than the others? | **Yes**, 80% of all traffic | No | A little | No |
| Does it have special security or legal rules? | No | **Yes**, a yearly audit | No | No |
| Does it depend on slow or shaky outsiders? | No | Yes, the bank | **Yes**, phone companies | No |
| Is there a separate team for it? | No | No | No | No |
| **Decision** | Service | Service | Service | One program, five modules |

This picture shows the same choice.

```mermaid
quadrantChart
  title Which part pays for its own service
  x-axis Changes with the others --> Changes alone
  y-axis Same needs as the others --> Very different needs
  quadrant-1 Own service
  quadrant-2 Talk again about the cut
  quadrant-3 Module in the main program
  quadrant-4 Module, maybe later a service
  "Search": [0.78, 0.86]
  "Payments": [0.86, 0.74]
  "Messages": [0.80, 0.62]
  "Reviews": [0.66, 0.24]
  "Guests": [0.34, 0.30]
  "Prices": [0.16, 0.20]
  "Booking": [0.12, 0.36]
  "Rooms": [0.22, 0.10]
```

**3. Move one part at a time, behind the same contract.**

Booking asks for a price through an interface. First, the answer comes over the network. Later it comes from the next room.

```csharp
public sealed record StayRequest(int RoomId, DateOnly From, DateOnly To, bool EarlyCheckIn);
public sealed record Quote(decimal Room, decimal Extras)
{
    public decimal Total => Room + Extras;      // old readers keep their number
}

public interface IPrices
{
    Task<Quote> GetQuoteAsync(StayRequest request, CancellationToken ct);
}

// Before: each question leaves the house.
public sealed class PricesOverHttp(HttpClient http) : IPrices
{
    public async Task<Quote> GetQuoteAsync(StayRequest request, CancellationToken ct)
    {
        using var answer = await http.PostAsJsonAsync("/quote", request, ct);
        answer.EnsureSuccessStatusCode();
        return (await answer.Content.ReadFromJsonAsync<Quote>(ct))!;
    }
}

// After: the same question, answered in the next room.
public sealed class PricesModule(IRateTable rates) : IPrices
{
    public async Task<Quote> GetQuoteAsync(StayRequest request, CancellationToken ct)
    {
        var nights = request.To.DayNumber - request.From.DayNumber;
        var rate = await rates.NightlyRateAsync(request.RoomId, ct);
        return new Quote(rate * nights, request.EarlyCheckIn ? 300m : 0m);
    }
}
```

A setting chooses which one is used. For three days, both run, and the program compares their answers in the log. Then the old five services are switched off.

Running both is only safe for questions, such as a price. If two versions both *book* a room, the guest pays twice. For actions, only one side may act: the team moves a few hotels first, and then the rest.

- The order is Prices, Rooms, Booking, Guests, Reviews. Each takes about two weeks. The rest of the 14 weeks goes to the three real services.
- Search, Payments and Messages are merged too, each from five services into one.
- After each step, the team could stop, and things would already be better.

**4. Give data one owner, and let the database guard it.**

The four programs still use one database server, because that's cheap and simple. The price: if this server stops, all four stop. But each module has its own schema, and each program its own login.

```sql
CREATE SCHEMA booking;   CREATE SCHEMA payments;   CREATE SCHEMA search;

CREATE ROLE stays_app LOGIN;   CREATE ROLE payments_app LOGIN;

GRANT USAGE ON SCHEMA booking TO stays_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA booking TO stays_app;
GRANT USAGE ON SCHEMA payments TO payments_app;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA payments TO payments_app;
-- stays_app has no right on "payments": a shortcut fails on the first try
-- these grants cover today's tables only: see ALTER DEFAULT PRIVILEGES for new ones
```

**5. Protect the few contracts that are left.**

Three network borders remain. For each, the caller writes a small test: "this is what I send, and this is what I need back". The service runs the tests of its callers before each release. This is called a **contract test**.

> **Wait, why this?** Rohan asks: *"So microservices were a mistake? Shall I tear the page out of the Atlas?"*
>
> **Reasons and costs** (Sunita, with the pencil):
> - No. Three services are still there, and each earns its price. Search can grow alone. The payment audit looks at one small program, not at everything.
> - Shared code isn't free. In the one program, a mistake in Reviews can take Booking down with it.
> - *When microservices are the better option:* you have many teams, they often wait for each other, and you know your business parts well. Then the premium buys something that nothing else gives you: teams that don't have to wait.

### The design after

Forty boxes would not fit on this page. Four do.

```mermaid
flowchart TD
  guest["Guest's phone"]
  gate["Gateway"]
  subgraph stays["Stays: one program, one release"]
    booking["Booking"]
    prices["Prices"]
    rooms["Rooms"]
    guests["Guests"]
    reviews["Reviews"]
  end
  search["Search service<br/>grows alone"]
  pay["Payment service<br/>own audit"]
  bus["Message bus"]
  msg["Message service<br/>slow partners"]
  guest --> gate
  gate --> search
  gate --> booking
  booking --> prices
  booking --> rooms
  booking --> pay
  booking -- "news" --> bus
  bus --> msg
  bus --> search
```

- Inside Stays, the walls are real. A test stops the build if Reviews reads a table of Booking. [Chapter 4](#atl-c04) shows how.
- If Reviews ever gets its own team, it can move out. The door is already in the right place.

### Did it work?

Six months after that Thursday, Lisa sends the numbers.

| Measure | Before | After |
|---|---|---|
| Services | 40 | 4 |
| Services changed for one feature | 6.0 | 1.2 |
| Lead time, middle value | 19 days | 6 days |
| Releases | 8 evenings a month | 44 a month, in the daytime |
| Calls for the booking page | 14 | 3 |
| Booking page | 580 ms | 3 × 35 + 90 = 195 ms |
| Upkeep | 240 h a month | 4 × 6 = 24 h a month |
| Time down from the chain, if each part is up 99.9% | About 10 h a month | About 2 h a month |
| Cloud bill, illustrative | ₹2.4 lakh a month | ₹0.9 lakh a month |

And what got worse?

- The build and test of Stays takes 14 minutes. For one small service, it took 3.
- In week 20, a memory problem in Reviews slowed Booking for 25 minutes. In separate services, it wouldn't have.
- Stays grows as one block. If only Prices needs more power, all five get it.
- For 14 weeks, the hotels got half as many features. Lisa had to defend that every Monday.

Others have gone back a little too. The company Segment had one service for each place it sends data to. It joined them into one, because the upkeep ate the team's time, and it kept separate services in other places.

## 6 · Same shape, five other places

Four of these five places can pay the price of separate services.

### Scenario 1 · Online shop: 300 engineers in one line

A large online shop has 28 teams. All of them put code into one program with one release a day. On a bad day, 40 changes wait behind one broken test.

Here, microservices solve a real problem. The shop cuts by business part: catalogue, basket, payment, delivery, returns. Each team gets one to three services and can release at any time.

Change one thing: pay for a platform team first. It gives everybody the same way to build, release, log and alert. Without it, 28 teams invent 28 ways.

Watch the number of services. Uber wrote in 2020 about its 2,200 services: to find one fault, engineers sometimes had to look at about 50 of them. They put services into groups called domains, and gave each group one front door. So even giants merge, at least on the map.

### Scenario 2 · Public service: one sign-in for 60 departments

A state government has 60 departments. Each has its own login, so citizens have 60 passwords, or in reality one weak password 60 times.

A shared **sign-in service** makes sense here. It's the old idea of SOA: some things should exist only once, for everybody. It has its own team, its own security checks, and a promise about uptime.

Change one thing: it must be boring. New versions keep old contracts for two years, because small departments change slowly.

Watch two dangers. First, when sign-in is down, 60 departments are closed. So it needs more copies and more care than anything that uses it. Second, everybody will want to put "just one more field" into it. Its owner must be good at saying no. A shared service that knows everything becomes the new monolith.

### Scenario 3 · Health: the part that needs an approval

A company makes a viewer for X-ray pictures, used in 70 hospitals. One small part measures lengths in the picture and proposes a value. For this part, each change needs a formal approval that takes ten weeks. The rest is lists, search and printing, and it changes every week.

If all of it is one program, every small change may have to wait ten weeks. So the measuring part becomes its own service, with its own tests, papers and version number.

The team has only nine people, but the cut is still right. It follows a line that already exists: *what must be approved, and what needn't be*. Ask the approval office early if it accepts this line.

Watch the border. If the viewer changes the picture before it sends it, the approval may mean nothing. So the contract says exactly what the measuring part receives, and the viewer shows its result without changing it.

### Scenario 4 · Game: what to cut, and what never to cut

A racing game has 90,000 players in the evening and three teams. The shop, the player profile and the matchmaking (finding opponents) are separate services. They change at different speeds, and if the shop is down, people can still race.

But the race itself isn't cut. Cars, road, crashes and time are in one process, 60 times a second. A network call inside that loop would be visible on the screen.

Change one thing compared with a shop: a race server lives for eight minutes and then disappears. So the platform must start and stop servers quickly.

Watch the evening. All players come at the same time, so a failing profile service gets more calls, not fewer. Give each call a time limit, and let people race as a guest.

### Scenario 5 · Open source: the help desk with 23 containers

Volunteers write a free help desk program. About 4,000 small clubs and schools run it, each on its own little server. The new version is "modern": 23 containers, a message bus and a gateway.

It looks right, because the code is clean, and many people work on it. But look at who *runs* it. It's a teacher, on a Sunday, with an old computer. She has to update 23 things and find out which one is red. In the forum, the most common question is now "how do I go back?"

The better shape is a **modular monolith**: one container and one database, with clear modules inside. Volunteers can still work on separate modules. For special wishes there are [plug-ins](#atl-c05).

Watch out for this mistake in your own work: the price of an architecture is paid by those who operate it, not by those who draw it.

## 7 · A new page in the Atlas

**A Saturday in October. Naksha House.**

Lisa has come to Bhopal, with a parcel. The big paper book is open on the table, and Nisha is drawing.

"I've got only one question left," says Lisa. "How big should a service be?" She thinks for a moment. "I suppose it depends."

Everybody stops moving. Suresh slowly turns off his radio. Rohan pushes the glass jar over the table with one finger, very politely.

"One rupee," he says. "Unless you finish the sentence."

She looks for a coin. She has none. So she puts a key into the jar.

"It depends on who changes it," she says then. "If one team can change and release it alone, it's small enough. If two services always go out together, they're too small, and I put them back into one. And if two teams wait for each other in one program, *then* I cut, at the place where they stop talking."

"You can have your key back," says Sunita.

"Please," says Lisa. "Keep it."

She opens the parcel. Inside are six old locks, cleaned and oiled. The cupboard has a new one now. Everybody in the office has a key, and they drink too much tea.

On the new page, there are two drawings: a cake cut into layers, and a cake cut into pieces. "If you want to give a guest some cake," says the text, "which cut do you use?" Under it, Manoj has written the price of 40 plates.

Then the phone rings. Suresh listens, and his eyebrows go up.

"It's a parcel company," he says, with his hand over the phone. "There's an angry customer on the other line, and... I think there's a rooster."

"A real one?"

He listens again. "It crows very regularly," he says. "Every ten minutes."

**→ Next: [Chapter 8 · The parcel that heard everything](#atl-c08)**

## When to choose it, and when not

Use this table before you cut anything. Count people and reasons, not requests a second.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| How many teams? | Four or more, and they wait for each other | One to three: [modular monolith](#atl-c04) or service-based |
| How well do you know the parts? | They haven't moved for a year | They still move every month: keep them in one program |
| Do parts have very different needs? | Yes: load, security, approval, partners | No: modules are enough |
| Can you release automatically? | Yes, in minutes, with a way back | No: build that first, you need it for every shape |
| Who gets up at night? | Each team for its own service | One person for everything: one program |
| Must several parts change data in one moment? | Rarely | Often: keep them in one service |
| Who installs it? | You | Your customers: [one package with plug-ins](#atl-c05) |

These are the first signs that your services have grown in the wrong direction:

- Releases need a list with an order. Next step: merge what's on the list.
- A new colleague needs a map to add one field. Next step: group services into domains with one front door each.
- Most calls go in a chain, and everyone waits for everyone. Next step: tell others with [events](#atl-c08), or merge.
- A test needs 15 services to run. Next step: contract tests, and fewer services.

## Use it in your own project

This list for Monday needs your release history and an honest hour.

- [ ] Take the last 30 features. Count how many services each of them changed. Write down the average.
- [ ] List the pairs of services that go out together more than 7 times out of 10.
- [ ] For each service: which team owns it, and which other services write into its tables?
- [ ] Multiply: number of services × 6 hours a month (or your own number). Is that a price you want to pay?
- [ ] Read the names of your services to somebody from the business. Which ones do they understand?
- [ ] Choose **one** pair to merge. Only one. Then measure again.

Here's a decision record you can copy.

```markdown
# ADR 007: Merge 40 layer services into one program and three services

## Status
Accepted

## Context
- 11 engineers run 40 services. A feature changes 6.0 services on average.
- Services were cut by layer (api, checks, rules, data, jobs) for 8 business parts.
- 17 tables are written by more than one service.

## Decision
- Rooms, Prices, Booking, Guests and Reviews become modules of one program, "Stays".
- Search, Payments and Messages stay services: own load, own audit, slow partners.
- Every module and service owns its schema. Nobody reads another one's tables.
- We merge one part at a time, behind the same interface.

## Consequences
- Good: one change, one release. Less upkeep, fewer network calls.
- Bad: the parts of Stays grow together and can hurt each other.
- For 14 weeks we ship about half as many features.

## When we look again
- A second or third team works in Stays, and they wait for each other.
- One module needs more than three times the power of the others.
```

This small **fitness function** (an automatic check of one quality of the architecture) guards the most important number. It runs every week on the release history, and fails when services begin to travel in groups again.

```python
from collections import Counter
from itertools import combinations

def check(features, max_average=1.5, max_share=0.7, at_least=5):
    """features: one set of changed services for each feature."""
    problems = []
    average = sum(len(f) for f in features) / len(features)
    if average > max_average:
        problems.append(f"a feature touches {average:.1f} services on average")
    alone = Counter(s for f in features for s in f)
    pairs = Counter(p for f in features for p in combinations(sorted(f), 2))
    for (a, b), n in pairs.items():
        share = n / min(alone[a], alone[b])
        if n >= at_least and share > max_share:
            problems.append(f"{a} and {b} changed together {n} times: merge them?")
    return problems

good = [{"stays"}] * 20 + [{"search"}] * 4 + [{"stays", "payments"}] * 6
bad = [{"booking-api", "booking-rules", "booking-data"}] * 9 + [{"search"}] * 3
print(check(good))
print(check(bad))
```

The first list comes back with one warning, and that's worth a talk:

```plaintext
['payments and stays changed together 6 times: merge them?']
['a feature touches 2.5 services on average', 'booking-api and booking-data changed together 9 times: merge them?', 'booking-api and booking-rules changed together 9 times: merge them?', 'booking-data and booking-rules changed together 9 times: merge them?']
```

- It's a question, not an order. Payments stays alone, because the audit is worth more than the extra release.
- Look at the contract, though. It may be too narrow.

These tools help. Check the current docs, since products change.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Run services | Container Apps, AKS | Kubernetes | Four programs on two servers |
| Front door | API Management, Application Gateway | YARP, Envoy, Kong | One reverse proxy |
| News between services | Service Bus, Event Grid | RabbitMQ, Kafka | An outbox table that's read every few seconds |
| Traces | Application Insights | OpenTelemetry with Jaeger | One request number in each log line |
| Contract tests | In the build pipeline | Pact | A shared folder with example questions and answers |
| Guard inner walls | In the build pipeline | ArchUnitNET, NetArchTest, Packwerk | A test that searches for forbidden imports |

> **Why Container Apps, and not AKS?** Eleven engineers run four programs with 45 requests a second. Container Apps gives each program its own size and its own release, without a cluster to look after. AKS would add upgrades and network plugins to a week that's already full. **I'd change when** a program needs the Kubernetes API, or when the company already has people who run clusters. [Duel in detail](#why-container-apps/h-container-apps-or-aks)

## In plain English

Think of a small restaurant with five people in the kitchen.

The owner reads a book about large hotels. So she builds five kitchens in five houses: one for cutting, one for frying, one for salt, one for plates and one for tasting. Each is spotless. Each does one thing.

Now a guest orders an omelette. The eggs travel through five houses, with a boy on a bicycle between them. If the salt house is closed, there's no omelette. And if she wants a new dish, five houses must agree on it first.

A good second kitchen is different. In summer, the restaurant sells 600 portions of ice cream a day. So the ice cream gets its own house, with its own cold room and two people who do nothing else. If the ice cream machine breaks, the omelettes still come.

**Where this example does not fit.** Eggs can only be in one house at a time. Data can be copied easily, and that's more dangerous: five houses each think that they have the right one.

## How to use this in an interview

These sentences show experience, not fashion.

- "I'd start with a modular monolith, and take a part out when it has a reason: own team, own load, own risk or own speed."
- "My test for a boundary is simple. Can this service be released alone?"
- "I'd look at which services change together in the release history. That shows a distributed monolith quickly."
- "Microservices solve a people problem first. With one team, I'd have the cost without the benefit."
- "Research by DORA links fast delivery to teams that can test and release on their own. Many service landscapes don't give them that."

Here's what an interviewer listens for.

| Red flag | Strong answer |
|---|---|
| "Microservices scale better" | "Which part must grow? A monolith can also run in ten copies" |
| "Each service should do one thing" | "Each service should own one part of the business, with its rules and its data" |
| "One database for each table" | "One owner for each table; the number of servers is a separate question" |
| "We'll fix it with a release train" | "If they must go together, I ask why they're apart" |
| "Going back would be a failure" | "The facts changed or we learned something. Merging is normal work" |

**Follow-up question:** *"Two services need the same customer data. What do you do?"*

A good answer: first I ask who may *change* it, because there must be one owner. If the other one only needs the name and the city, it can keep a copy that's updated by events. That copy may be a few seconds old. If it needs the exact value now, it asks through the contract. If both change the data all the time, the wall is probably in the wrong place.

## Check your understanding

Think first, then open the answer.

1. What's the difference between a distributed monolith and microservices?

<details><summary>Answer</summary>

Microservices can be changed and released alone. In a distributed monolith, they must move together, because one business part is spread over several services or they share data. You pay for the network, and you don't get the freedom.

</details>

2. A start-up with five engineers builds a new app for dog walkers. The founder has read that big companies use microservices. Which shape would you pick, and why?

<details><summary>Answer</summary>

A modular monolith. There's one team, the business parts are still moving, and speed matters most. Clear modules keep the door open. If dog walking becomes large, one module can move out.

</details>

3. Ten services are called one after another, and each is up 99.9% of the time. How often does the whole chain work?

<details><summary>Answer</summary>

0.999 to the power of 10 is about 99.0%. That's about 7 hours of trouble in a month of 720 hours. Fewer calls in the chain, or messages that can wait, make it better.

</details>

4. In the story, the team was once larger, and still slower. Why is that a useful fact?

<details><summary>Answer</summary>

It tests the idea "we're too few". If size were the cause, 17 people should have been faster than 11. They needed 21 days, not 19. So the cause must be something that didn't change: how the services were cut.

</details>

5. An insurance company has 120 engineers in nine teams. All work in one program with one release every two weeks, and teams often wait for each other. The business parts have been stable for years. What would you pick?

<details><summary>Answer</summary>

Now services make sense, because many teams wait and the parts are well known. Begin with one part that changes often and has few links to others. Build the automatic release and the monitoring with it. Then decide about the second one with real numbers.

</details>

6. Search gets 80% of the traffic. Is this a good reason to make it a service?

<details><summary>Answer</summary>

Often yes, because it can then grow alone and use a data store that's good for searching. But check first if it's really a problem. If all traffic fits on two small servers, a module is still enough.

</details>

7. The tax rules of a payroll program change every month and are written by three tax experts. All the rest is written by six developers, who release twice a year. Would you cut here?

<details><summary>Answer</summary>

There's a good line: different people, a different speed. It doesn't have to be a network service, though. A [plug-in](#atl-c05) or a rules package with its own release may be enough. Choose a service only if it must also grow alone or be used by several programs.

</details>

8. Why did the team keep the same interface while it moved Prices into the main program?

<details><summary>Answer</summary>

So the callers didn't have to change. A setting could choose the old way or the new way, both could be compared, and going back was easy. The move became many small steps, not one big day.

</details>

## Key takeaways

- **A boundary is good when a change stays on one side of it.** Tidy and small aren't enough.
- **Cut by part of the business, not by technical layer.** Cake is cut from top to bottom.
- **If services must be released together, they're one service.** Your release history already knows it.
- **Microservices are for teams that wait for each other.** With one team, you pay and get little.
- **Every service costs something each month,** even when nobody touches it.
- **A part needs a reason to live alone:** own team, own load, own risk or own speed.
- **Merging is normal work.** Going back isn't losing; it's having learned something.

## What next?

Go on with the story, or go deeper into one part:

- Next chapter: [The parcel that heard everything](#atl-c08)
- [One extraction from a monolith, week by week](#arch-microservices/h-one-extraction-week-by-week)
- [How to find the seams with event storming](#services-breaking-monolith/h-event-storming-how-swiftbite-found-its-seams)
- [A pattern for each problem: the selection matrix](#dp-selection-matrix)
- [Moving a system stone by stone](#atl-c18)
- [The map of all shapes](#atl-story)

Two questions for your team:

1. How many services did our last feature touch, and which of them really had something to do?
2. If we could remove one wall this month, which one would nobody miss?

## Sources

- Martin Fowler, Microservice Premium: https://martinfowler.com/bliki/MicroservicePremium.html
- Martin Fowler, MonolithFirst: https://martinfowler.com/bliki/MonolithFirst.html
- DORA, loosely coupled teams: https://dora.dev/capabilities/loosely-coupled-teams/
- Segment, Goodbye Microservices: https://www.twilio.com/en-us/blog/developers/best-practices/goodbye-microservices/
- InfoQ on Segment's way back: https://www.infoq.com/news/2020/04/microservices-back-again
- Uber, Domain-Oriented Microservice Architecture: https://www.uber.com/en-US/blog/microservice-architecture/
- CodeScene docs on change coupling: https://codescene.io/docs/guides/technical/change-coupling.html
- Azure Architecture Center, architecture styles: https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/
- Fundamentals of Software Architecture, 2nd edition: https://nealford.com/books/SAF2e.html
- Fitness functions, InfoQ: https://www.infoq.com/articles/fitness-functions-architecture/
