---
title: Case study 2 · Global flash-sale checkout
track: System Design
date: 2026-12-01
summary: Designing PulseStream Drops, where 5 million people around the world press Buy on 10,000 limited sneakers at 18:00 IST. The system must not oversell, must not crash, and must not let bots win.
---

How can a shop sell 837 pieces of something when it has only 800? The number stands on a screen in PulseStream's big room, and it is not a typing mistake. After this page, you can design a sale where 5 million people want 10,000 pairs in the same second. Exactly 10,000 are sold, and everyone has a fair chance.

## Learning objectives

After reading this page, you'll be able to:

- Estimate the crowd and see which layer must do the work.
- Design a waiting room and a fair lottery.
- Claim stock so that you never sell more than you have.
- Handle payment timeouts, bots and failures during the sale.
- Plan the steps for the day of a big sale.

## In short

A flash sale is a short sale of a few items that many people want. It has the hardest kind of traffic in online shopping: **millions of people, one product, one second**.

Processing 10,000 orders is easy. The hard part is this:

- **handle 5 million people who arrive at once**;
- **sell exactly 10,000 items, never 10,001**;
- **do it fairly**.

The answer is a set of ideas. Each one removes load before it reaches the hard part:

- a static page at the edge (a fixed page saved on servers close to users);
- a virtual waiting room with a lottery (random draw);
- a cheap first check held in memory;
- a small, trusted list of stock that **cannot** oversell, because of how it is built.

> **Related tracks:** [Databases in Depth: Ch 4 · Concurrency, isolation levels, locking and deadlocks](#db-concurrency); [Kubernetes and AKS: Ch 9 · Autoscaling pods, nodes and events](#k8s-autoscaling).

## Words you need

| Word | Simple meaning |
|---|---|
| Oversell | Selling more items than you have |
| Thundering herd | A huge number of requests all at the same moment |
| Edge / POP | Servers close to the user (POP means point of presence) |
| Origin | Your own servers, behind the edge |
| Cache | A fast, temporary copy of data |
| Atomic | Happens completely as one step. Nothing can get in between. |
| Slot row | One database row that stands for one pair of sneakers |
| Reservation | A hold on a pair while the buyer pays |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Webhook | A message the payment company sends to your server |
| Saga | A chain of steps, where each step has an "undo" action |
| Gate | A quick check that turns people away early |
| Failover | Switching to a backup server when the main one fails |
| Reconciliation | Checking that different records match |

## The story

It is Monday, 09:10, three weeks before the Drop (a timed limited sale). The big-room screen shows last month's hoodie Drop:

- the request graph shoots straight up at 18:00:00;
- a flat red line from 18:00:04;
- a sales counter stuck at **837 of 800**.

Nobody has sat down yet.

It is year 5. PulseStream Drops are now the company's biggest source of money. Rajesh, the CEO, has just signed the biggest deal of the year. It is a limited sneaker line made with Priya. **10,000 pairs. One Drop. 18:00 India time on a Saturday.** Priya tells her 40 million followers.

Meera, the CTO, calls a meeting in the big room.

"Last month's Drop was 800 hoodies, and it went badly," she says. "The API crashed at 18:00:04. People refreshed. The refreshes made it worse. When it came back, we had sold **837** hoodies. Thirty-seven people paid for a hoodie that did not exist. Nisha spent a week sending refunds and saying sorry."

Nisha, the database engineer, nods. "The stock check and the stock update were two separate statements. Under heavy load, two requests read 'one left' at the same time. A very common bug."

Suresh, who leads the SRE team (keeps the site running), adds the numbers. "Priya has fifty times more followers than that hoodie creator. Marketing expects **5 million** people on the page at 18:00. Say they all press Buy in the same ten seconds, with retries and refreshes. Then we get well over a million requests a second at the edge."

Meera looks at you. "I want three things. We never sell a pair we do not have. The site stays up for everyone, including people who are not in the Drop. And it is **fair**. A teenager in Pune on a slow phone has the same chance as a bot farm (many automated programs) on fast fibre. You have three weeks."

> **Aha!** The number of orders is tiny. 10,000 orders is a slow afternoon for PulseStream. The problem is the **ratio**: 500 people want each pair, all at the same time. Every idea in this design makes it cheap to turn away the 499 who will not get one.

## Step 1 · Requirements

Two promises stand above all others: the stock is correct, and the sale is fair.

### Functional requirements

Look at F4. An unpaid pair goes back on sale, so "sold out" is not always the end.

| # | Requirement |
|---|---|
| F1 | A Drop page with the product, a countdown, and a **Join** button that opens 15 minutes before the Drop |
| F2 | Let people into checkout in a **fair, random** order, among everyone who joined before 18:00:00 |
| F3 | A user who is let in can **reserve** (hold) one pair (one per person) and has **10 minutes** to pay |
| F4 | Unpaid reservations **expire** (end). The pairs go back on sale to people still waiting ("second chance"). |
| F5 | Always show a clear status: waiting, your turn, reserved, paid, sold out |
| F6 | Order confirmation, receipt, and hand-off to shipping after payment |

**In plain English:** let people queue early. Choose the order by lottery. Let each winner hold one pair for 10 minutes. Give unpaid pairs to the next people waiting.

**The everyday analogy:** a raffle at a village fair. Tickets are sold all afternoon. The draw decides the order. Each winner has ten minutes to collect the prize, or it goes to the next ticket. But a village raffle has 300 tickets and no bots. This one has 5 million tickets and people trying to cheat.

**Worked example: F3 and F4 together.**

1. Raju reserves at 18:00:07 and pays at 18:04.
2. Another winner reserves at 18:00:08 and walks away.
3. At 18:10:08 that pair returns to stock.
4. The threshold (the line that decides whose turn it is) rises a little more.
5. The next person in the lottery gets a second chance.

> **Boundary check:** "fair" means **the same chance for each checked person**, not a pair for everyone. 4,990,000 people still lose. And "sold out" at 18:00:10 is not final, because pairs come back from 18:10.

**Edge cases and exceptions:**

- **Joining from a phone and a tablet.** Each user gets one entry. The second join returns the same queue token (a signed digital ticket), with the same score.
- **The app is closed while waiting.** The queue token is saved on the device, and the server signs the score. So opening the app again loses nothing.

### Non-functional requirements

The first row is the strictest one. Only zero is good enough there.

| Property | Target |
|---|---|
| Correctness | **No oversell at all.** Never sell more than 10,000. Never charge someone without a pair. |
| Availability | The rest of PulseStream (feed, video, chat) is **not affected** by the Drop |
| Fairness | Joining earlier or later within the 15 minutes gives no advantage. One entry per checked person. |
| Latency (delay) | Status updates within about 2 seconds. Reservation reply under 1 second for users who are let in. |
| Abuse | Bots and scalpers (people who buy to resell) clearly fail (target: under 2% of pairs go to flagged accounts) |
| Scale | 5 million people join. Over 1 million requests a second at the edge in the first seconds. |

**Worked example: what the targets mean in pairs.** "Under 2% to flagged accounts" means at most **200 pairs** out of 10,000. "No oversell" means exactly zero. No small error is allowed. So the shape of the database enforces it, not a monitoring tool.

> **Boundary check:** no oversell does not mean no refunds. Someone who pays twice still gets a refund. So does someone who pays after their slot was safely given away. And "the rest of PulseStream is not affected" is true only if the Drop has its own servers, Redis and database, not shared ones.

> **Mini-challenge:** Rajesh asks for first come, first served, "for the excitement". Name two requirements it breaks.

<details><summary>Answer</summary>

- Fairness: the fastest network and the best bot win.
- Scale: everyone sends requests at exactly 18:00:00.000, so the rush is as bad as it can be.

It also puts bots at the front, which puts the abuse target at risk.

</details>

### Out of scope

We will not build these:

- A payment provider. PulseStream uses an outside one, through a payment page that the provider hosts.
- Shipping and warehouse work after the order is confirmed.
- Rules for reselling.

## Step 2 · Back-of-the-envelope

**In plain English:** this is quick, rough maths. The numbers decide which layer does the work. Here they show that the data is tiny and the crowd is huge.

**The everyday analogy:** a football stadium plans its entry gates for the crowd that arrives in the last ten minutes before the match. It does not plan them for the number of season tickets.

### The herd without any protection

```text
people on the page at 18:00    = 5,000,000
share pressing Buy in 10 s     ~ 100%
  (everyone came for this)
requests per person in 10 s    ~ 3 (click, retry, refresh)
requests in the first 10 s     = 15,000,000
average over those 10 s        = 1,500,000 requests/s
peak inside the first second   = several million requests/s
```

Say each request used only 1 ms of CPU (processor time). Then 1.5 million requests a second keeps **1,500 CPU cores** busy, only to say "sold out". And the requests are not that cheap. They use sign-in checks, the database and the payment provider.

### Joining the waiting room

```text
join window                    = 15 minutes (17:45 -> 18:00)
joiners                        = 5,000,000
average join rate              = 5,000,000 / 900 s
                               ~ 5,600 joins/s
last-minute skew               = 40% join in the final 60 s
                               = 2,000,000 / 60
                               ~ 33,000 joins/s
```

A join does real work (sign-in check, bot checks, one Redis write). But 33,000 a second, spread across regions, is a normal busy day for PulseStream's API servers.

### Status checks while waiting

```text
waiting clients                = 5,000,000
naive polling every 5 s        = 1,000,000 requests/s
                                 to the origin
edge-cached status file,       = each Front Door POP asks
  max-age 2 s                    the origin once per 2 s
with ~200 POPs                 ~ 100 origin requests/s
```

> **Aha!** That one line is the whole trick. The answer to "is it my turn?" can be **the same for everyone** (a single number). Then the CDN (the edge servers) can answer 5 million people, while the origin answers only 100 requests a second.

### Admission and inventory

Admission means letting people into checkout. Inventory means stock.

```text
pairs                          = 10,000
admission rate (chosen)        = 2,000 people/s
expected conversion            ~ 60% of admitted
  (some leave, some fail payment)
admitted until all reserved    ~ 10,000 / 0.6
                               ~ 16,700 people
                               ~ 8-10 s of admission
reservation calls to database  <= 2,000/s
```

### Payments

```text
reservations to pay            = 10,000 within 10 minutes
average payment rate           = 10,000 / 600 s ~ 17/s
realistic peak                 ~ 100-200/s
  (most pay in the first 2 minutes)
```

**Before** the Drop, get the payment provider to agree in writing how many payments a second it will handle.

### Storage and memory

```text
waiting-room entries in Redis  = 5,000,000 x ~100 bytes
                               ~ 500 MB
inventory and reservation rows = 10,000 rows -> trivial
orders                         = 10,000 -> trivial
```

The data is tiny. **This is only a problem of load and correctness.**

> **Boundary check:**
>
> - Every number here assumes the edge cache works. If it breaks, the origin gets 2.5 million status requests a second instead of 100 (see the war story near the end).
> - "3 requests per person" assumes a human. A browser add-on that refreshes by itself can make it 30.

**Edge cases and exceptions:**

- **You do not choose the number of POPs.** "~200 POPs" is an assumption. More POPs means more requests to the origin. With 2-second caching it is still hundreds a second, not millions.
- **Apps that skip the cache.** A buggy version that adds `?t=<timestamp>` makes every request different. Set the `state.json` route to ignore query strings (the part after `?`).

> **Mini-challenge:** the cached `state.json` is about 100 bytes. 5 million clients check it every 2 seconds. How much data does the edge send, and does the origin care?

<details><summary>Answer</summary>

2.5 million requests a second × ~100 bytes ≈ **250 MB a second** from the edge. Headers add more, and are usually much bigger than the body.

The origin still gets only about 100 requests a second. The data sent from the edge is a cost to check on the pricing calculator. It is not a capacity problem for PulseStream.

</details>

Together, these numbers make a funnel. Each layer turns away most of the load before it reaches the next one.

```mermaid
flowchart TB
  herd["5,000,000 people on the Drop page<br/>1.5 million requests/s with no protection"]
  edge["Azure Front Door<br/>static page + state.json, max-age 2 s"]
  origin["state.json origin<br/>about 100 requests/s"]
  join["Join API + Redis<br/>up to 33,000 joins/s in the last minute"]
  admit["Admit + checkout pass<br/>about 2,000 people/s"]
  sql["Azure SQL Database<br/>10,000 slot rows"]
  pay["Payment provider<br/>100 to 200 payments/s at peak"]
  herd --> edge
  edge -->|"one fetch per POP every 2 s"| origin
  herd -->|"Join, 17:45 to 18:00"| join
  join -->|"lottery threshold rises from 18:00"| admit
  admit -->|"reservation calls, at most 2,000/s"| sql
  sql -->|"10,000 reservations"| pay
```

## Step 3 · API design

A **token** is a signed note that proves what a user is allowed to do. This API needs two of them. Look for the two calls that return one:

```http
GET  /drops/42                         → static HTML/JS, cached at the edge for the whole Drop
GET  /drops/42/state.json              → { phase, threshold, soldOut, serverTime } cached 2 s at the edge

POST /drops/42/join                    → 200 { queueToken }            (auth, bot checks, one per user)
POST /drops/42/admit                   → 200 { checkoutPass } | 425 Too Early | 410 Sold out
POST /drops/42/reservations            → 201 { reservationId, expiresAt, paymentUrl }
     Idempotency-Key: <uuid>             (retries return the same reservation)
GET  /drops/42/reservations/{id}       → { status: reserved | paid | expired | released }

POST /payments/webhook                 ← from the payment provider (signed)
```

| Token | Contains | Signed by | Lifetime |
|---|---|---|---|
| **Queue token** | userId, dropId, a random lottery **score**, joinedBeforeStart flag | PulseStream (HMAC or JWT, two ways to sign data) | Until the Drop ends |
| **Checkout pass** | userId, dropId, device binding (tied to one device), expiry | PulseStream | 10 minutes |

"Why two tokens?" asks Amit. "One would be simpler."

"The queue token proves that Raju is in the lottery," you say. "The checkout pass proves that it is **his turn**."

"And if somebody sells the pass in a group chat?" asks Rajesh.

"It is tied to one device. On another phone, it is worth nothing."

**The everyday analogy:** a fair gives you a raffle ticket at the gate. If your number comes up, you get a wristband for the ride. The ticket proves you entered. The wristband proves it is your turn. It is on your wrist, so you cannot sell it.

**Worked example: Raju's calls.**

1. `join` at 17:53 returns his queue token.
2. An older version of the app calls `admit` as soon as its countdown reaches zero. It gets **425 Too Early**, because his score is not below the threshold yet.
3. It goes back to watching `state.json` and calls again at 18:00:06. Now it gets a checkout pass.
4. He taps Buy twice. This sends two `reservations` calls with the **same** `Idempotency-Key` (an ID that marks a repeat). Both return reservation `r_9c1`.

> **Boundary check:** a signed token proves who made it. It does not hide its content. Anyone who holds a JWT can read the data inside. That is fine here (Raju may see his own score). But never put another user's data in one.

**Edge cases and exceptions:**

- **Moving from Wi-Fi to 4G during checkout.** Tie the pass to a device key or session, not an IP address. Otherwise every network change looks like a stolen pass.
- **A new idempotency key for each tap** turns a double tap into two reservations. Create the key once per Buy screen. The unique index on user would still refuse the second one, but with a confusing error.

## Step 4 · Data model

> [!IMPORTANT]
> Redis makes the sale fast, but it is never the truth. The stock truth is in the SQL database.

### Inventory slots (Azure SQL Database), the source of truth

The source of truth is the master copy that everyone trusts.

**The everyday analogy:** a cloakroom with exactly 10,000 numbered hooks. However many coats arrive, there is no hook 10,001.

"10,000 rows for one kind of shoe?" asks Amit. "A counter is only one number."

"One number can be wrong by 37," says Nisha. "But nobody can sell a row that does not exist."

```sql
CREATE TABLE dbo.DropSlots (
    DropId         INT            NOT NULL,
    SlotNo         INT            NOT NULL,      -- 1 .. 10,000
    Status         VARCHAR(20)    NOT NULL,      -- Free | Reserved | Sold | PaymentUnknown
    UserId         BIGINT         NULL,
    ReservationId  UNIQUEIDENTIFIER NULL,
    ExpiresAt      DATETIME2      NULL,
    RowVer         ROWVERSION,
    CONSTRAINT PK_DropSlots PRIMARY KEY (DropId, SlotNo)
);

-- One pair per person, enforced by the database, not by hope.
CREATE UNIQUE INDEX UX_DropSlots_User ON dbo.DropSlots (DropId, UserId) WHERE UserId IS NOT NULL;
CREATE INDEX IX_DropSlots_Expiry ON dbo.DropSlots (DropId, Status, ExpiresAt);
```

> **Aha!** There are exactly 10,000 rows. A reservation **claims a row** (takes it). We do not depend on careful code to stop overselling. The design makes it **impossible**. All other layers are for speed, not correctness.

**Worked example: what happens to slot 4,817 that evening.**

1. At 18:00:07 it is `Free`.
2. Raju's claim sets `Reserved`, his `UserId`, a `ReservationId` and `ExpiresAt` of 18:10:07.
3. At 18:04 the webhook changes it to `Sold`.
4. If he had walked away, the expiry worker (a background job) would have set it back to `Free` at about 18:10:10.

> **Boundary check:** the filtered unique index (unique only for some rows) limits each user to one pair only while `UserId` is set. When you release a slot, clear `UserId`, `ReservationId` and `ExpiresAt` together. If not, the user whose hold ended can never try again. An old `ExpiresAt` also confuses the expiry worker.

**Edge cases and exceptions:**

- **Filtered indexes need certain session settings** (such as `QUOTED_IDENTIFIER` and `ANSI_NULLS` on) for writes to the table. Most drivers set them by default. An old job that does not will have failed updates (check the current docs).
- **Creating the rows too late.** If someone misses the T-3 days step (3 days before), there is nothing to claim and the Drop sells zero. The runbook (step-by-step plan) checks the row count.

### Orders and outbox (same database)

The outbox is a table of messages that are waiting to be sent.

```sql
CREATE TABLE dbo.DropOrders (
    ReservationId  UNIQUEIDENTIFIER PRIMARY KEY,
    DropId INT, UserId BIGINT, SlotNo INT,
    Status VARCHAR(16),               -- AwaitingPayment | Paid | Cancelled
    PaymentRef NVARCHAR(64) NULL,
    CreatedAt DATETIME2, UpdatedAt DATETIME2
);
-- plus the transactional outbox table from Messaging Chapter 3
```

### Redis keys (Azure Managed Redis), speed only, never the truth

| Key | Type | Purpose |
|---|---|---|
| `drop42:joined:{b07}` | set (16 buckets by user hash) | Remove repeat joins and count joiners per bucket |
| `drop42:hist:{b07}` | hash: score band → count | Histogram (counts per range) of lottery scores, to work out the admission threshold |
| `drop42:threshold` | string | Current admission threshold (also published in `state.json`) |
| `drop42:stock:{s03}` | integer (20 shards) | Fast "is anything left?" gate, 500 per shard to start |
| `drop42:pass:{user}` | string, TTL 10 min | One checkout pass per user |

> **Boundary check:** every key in this table can be built again from SQL or calculated again. If one cannot (say, someone stores the only copy of a pass in Redis), it has become a source of truth. Then it needs the safe storage that SQL gives.

## Step 5 · High-level design

Two boxes in this picture protect all the others: Front Door at the top, and Redis next to the database.

```mermaid
flowchart TB
  U["5 million shoppers"] --> FD["Azure Front Door Premium<br/>static Drop page + state.json cache<br/>WAF, bot protection"]
  FD -->|"join, admit, reserve"| API["Drop API<br/>Container Apps, pre-scaled"]
  API --> RQ["Azure Managed Redis<br/>joins, lottery histogram,<br/>stock shards, passes"]
  API --> SQL["Azure SQL Database<br/>10,000 slots + orders + outbox"]
  CTL["Admission controller"] --> RQ
  CTL -.->|"publishes threshold"| ST["state.json origin"]
  FD --> ST
  API --> PSP["Payment provider<br/>hosted payment page"]
  PSP -.->|"signed webhook"| WH["Webhook receiver"]
  WH --> SB["Service Bus<br/>payment-events queue"]
  SB --> OW["Order worker"]
  OW --> SQL
  EXP["Expiry worker"] --> SQL
  EXP --> RQ
```

**The everyday analogy:** a theme-park ride. There is a long queue outside (the waiting room), a timed wristband (the checkout pass) and a ride with a fixed number of seats (the slot rows). The queue can be any length. The ride never seats more people than it has seats.

This is the path of one lucky shopper, Raju in Pune:

1. **17:52.** Raju opens the Drop page. It is static HTML from the Front Door edge. The origin does nothing.
2. **17:53.** He taps **Join**. The Drop API checks that he is signed in, pre-registered (signed up earlier) and not a bot. It adds him to the waiting room. It returns a queue token with a secret random score, say 0.0021.
3. **17:53 → 18:00.** His app reads `state.json` every 2 seconds (from the edge cache) and shows a countdown.
4. **18:00:00.** The controller starts raising the admission threshold from 0, by about 0.0004 a second (2,000 of 5 million joiners).
   - At 18:00:02 it is 0.0008.
   - At 18:00:06 it reaches 0.0024. Raju's app sees `threshold = 0.0024 > 0.0021`. It is his turn. This is well before the Drop sells out at about 0.004 (18:00:10).
5. His app calls **admit**. It swaps the queue token for a checkout pass tied to his device.
6. He taps **Buy**. The API checks the fast Redis stock gate, then **claims one slot row** in SQL. He has a reservation and 10 minutes.
7. He pays on the provider's page. The provider sends a signed webhook. The order worker marks his slot **Sold** and his order **Paid**.

"That was a winner," says Meera. "But almost everybody loses. What do the losers cost us after 18:00?"

"Nothing at the origin," you say. "Their app sees `soldOut: true` in `state.json` and **never calls the origin at all**."

> **Mini-challenge:** Raju's score is 0.0045. The Drop sells out at a threshold of about 0.004 at 18:00:10. What does he see at 18:00:12 and at 18:10:30?

<details><summary>Answer</summary>

At 18:00:12 he sees `soldOut: true`. He never calls the origin.

From about 18:10, expired reservations return pairs, and the controller starts raising the threshold again. If it passes 0.0045 before those pairs are taken, his app calls `admit` and he gets a second chance.

Whether it reaches 0.0045 depends on how many pairs come back. Each 0.0001 of threshold is about 500 people. So 0.0045 needs about 2,500 more people let in. That is roughly 1,500 returned pairs if 60% of them buy (illustrative).

</details>

## Step 6 · Deep dives

Nine hard parts follow. The first four go with the shopper, from the page to the payment. The other five are about what can go wrong around them.

> [!CAUTION]
> A payment timeout means the result is unknown, not failed. Don't free the reserved item only because of a timeout.

### Deep dive 1: pre-registration and the static Drop page

The cheapest request is the one that never reaches you.

**The everyday analogy:** a printed programme at a concert. Thousands of people read the order of songs on paper. Nobody queues at the stage door to ask what is next.

"Marketing expects 5 million people," says Suresh. "I can't size servers for a guess."

"Then let people sign up some days before," you say. "You can count them."

**Pre-registration (days before).** To enter a Drop, an account must have:

- a checked (verified) phone number;
- a payment method saved;
- an account age or purchase history above a minimum.

Pre-registration closes an hour before the Drop. This does three things:

- It tells you the **real** number of people, so you can size the system.
- It moves slow, costly checks **out of the busy minute**.
- It makes bot accounts expensive.

**The static Drop page.** The Drop page is HTML, CSS, JS and images that are built in advance. They are stored in Blob Storage (file storage) and served through Front Door. They have a long cache time and a versioned URL (the address changes with each version). All changing information comes from one tiny file:

```json
{ "phase": "admitting", "threshold": 0.0024, "soldOut": false, "serverTime": "…" }
```

`state.json` is sent with `Cache-Control: public, max-age=2`. Every app in the world reads the same file from its nearest edge.

| Approach | Origin load during the rush | How fresh | Complexity |
|---|---|---|---|
| A page built for each user | Millions of requests/s | Perfect | Low, until it crashes |
| Static page + each user asks an API again and again (polling) | About 1 million requests/s | Good | Medium |
| **Static page + shared state cached at the edge** | **About 100 requests/s** | About 2 seconds | Low |
| Server push (WebSockets/Web PubSub) to 5M clients | Many open connections. Every update is sent to 5M sockets. | Under a second | High; see [Chapter 1](#sd-networking) |

> **Watch out!** The app's countdown must use **`serverTime` from `state.json`**, not the phone's clock. Phone clocks are often wrong by some seconds. People will notice if a friend's countdown reaches zero first.

> **Boundary check:** `max-age=2` means every status is up to 2 seconds old, plus the time between checks. A user may see "your turn" or "sold out" a few seconds late. For example, a friend on the same sofa may read "sold out" two seconds before Raju does. That is the price of only 100 origin requests a second. It is also why the server checks admission again.

**Edge cases and exceptions:**

- **`serverTime` can also be old.** A cached file can be 2 seconds old when it arrives. Add the response's `Age` header (how long it sat in the cache) to `serverTime` before you set the countdown.
- **Purging (clearing) the Drop page during the Drop** sends many requests to Blob Storage. Use versioned URLs and never purge during the busy minutes.

### Deep dive 2: the virtual waiting room and the lottery

There are three ways to decide who goes first:

| Model | How it works | Fair? | Rush at 18:00:00? |
|---|---|---|---|
| **First come, first served** | The first request to arrive wins | No: it rewards fast networks, bots and people who keep refreshing | **Worst**: everyone clicks at the same millisecond |
| **FIFO queue by join time** (first in, first out) | People who join earlier go first | Partly: it rewards whoever joins at 17:45:00.000, so the rush just moves to 17:45 | Moves the rush earlier |
| **Random lottery among early joiners** | Everyone who joins before 18:00 gets a random place | Yes: joining at 17:46 or 17:59 is the same | **None**: there is no reason to rush at any moment |

PulseStream uses the **lottery**. It is built so that nobody needs to ask "what is my position?":

1. **At join**, the server picks a random score between 0 and 1 with a secure random generator. It puts the score, signed, inside the queue token. Users who join **after** 18:00 get a score of 1 plus the time since 18:00, as a part of a day. So they are behind every early joiner, in the order they joined.
2. The server adds the score to a **histogram** in Redis. It has 1,000 bands (ranges), split into 16 buckets by user hash, so no single key is too busy.
3. **From 18:00**, the admission controller raises a **threshold** every 250 ms. About 2,000 people a second end up with scores below it. It uses the histogram to turn "let in 500 more" into "raise the threshold from 0.0020 to 0.0021".
4. It writes the threshold to `state.json`. Each app compares its own score with the threshold itself.
5. When an app's score is below the threshold, it calls **admit**. The server checks the signature on the queue token and checks that the score really is below the current threshold. Then it gives a checkout pass.

This is the lottery as one app sees it:

```mermaid
sequenceDiagram
  participant C as Raju's app
  participant API as Drop API
  participant R as Azure Managed Redis
  participant CTL as Admission controller
  participant ST as state.json at the edge
  C->>API: POST join, before 18:00
  API->>R: add to the joined set and the score histogram
  API-->>C: signed queue token with a secret score
  loop every 250 ms from 18:00
    CTL->>R: read the histogram
    CTL->>ST: write a higher threshold
  end
  loop every 2 s
    C->>ST: GET state.json
    ST-->>C: current threshold, from the edge cache
  end
  Note over C: My score is below the threshold, so it is my turn
  C->>API: POST admit with the queue token
  API->>API: verify the signature and the score
  API-->>C: device-bound checkout pass
```

```csharp
// Shape only: check names against the package versions you install.
public sealed class JoinService(IConnectionMultiplexer redis, IQueueTokenSigner signer)
{
    public async Task<string> JoinAsync(long userId, int dropId, DateTimeOffset dropStart, DateTimeOffset now)
    {
        var db = redis.GetDatabase();
        var bucket = (int)((ulong)userId.GetHashCode() % 16);

        // One entry per user. SADD returns false if the user already joined.
        if (!await db.SetAddAsync($"drop{dropId}:joined:{{b{bucket:D2}}}", userId))
            return await signer.ReissueAsync(userId, dropId);         // same score as before

        double score = now < dropStart
            ? RandomNumberGenerator.GetInt32(1_000_000) / 1_000_000.0  // lottery for early joiners
            : 1.0 + (now - dropStart).TotalSeconds / 86_400.0;         // late joiners: behind everyone, FIFO

        if (score < 1.0)
            await db.HashIncrementAsync($"drop{dropId}:hist:{{b{bucket:D2}}}", (int)(score * 1000));

        return signer.Sign(new QueueToken(userId, dropId, score, JoinedEarly: score < 1.0));
    }
}
```

> **Watch out!** The score must be **secret until it matters**, and it must be **signed**. If apps could choose their own score, or read other people's scores, people would race to make fake tokens. HMAC-signed tokens, checked on every admit call, stop this.

> **Mini-challenge:** the controller wants to let in 2,000 people per second. The histogram shows 5,000 people per band of width 0.001. How much should the threshold rise every 250 ms?

<details><summary>Answer</summary>

2,000 a second is 500 people per tick (one 250 ms step).

500 people ÷ 5,000 per band = 0.1 of a band = **0.0001**.

That is 0.0004 a second, the same rate as in Raju's story.

</details>

**The everyday analogy:** a raffle drum. Buying your ticket first does not put it on top, because the drum mixes them all. But nobody turns a drum at 18:00. Each score is drawn **before** the Drop (at join). The "draw" is just a rising line that everyone can see.

> **Boundary check:** the lottery is fair **per ticket**. So it is only as fair as "one ticket per person". Pre-registration and limits per payment method do that job (Deep dive 5). Also, the lottery decides the order of entry, not of payment. A winner on a slow payment page still loses the pair after 10 minutes.

**Edge cases and exceptions:**

- **Histogram writes lost** in a Redis failover. The controller lets in a few more or fewer per tick. The gate and SQL still limit sales to 10,000.
- **A winner who was away** comes back after their turn. While the Drop is not sold out, the threshold is still above their score, so `admit` still works. Being late costs nothing, except the pairs others took in the meantime.

### Deep dive 3: the inventory gate and the slot claim

**In plain English:** many people try to take the last items at once. You need a way where exactly one person gets each item, nobody waits behind everyone else, and a crash cannot give out an item twice.

**The everyday analogy:** the cloakroom again, with many staff. A slow cloakroom has one book, and everyone queues to sign it. A fast one lets each staff member take any empty hook. They skip hooks where a colleague is already hanging a coat. In SQL, that skipping is `READPAST`.

Admission brings about 2,000 people a second to the Buy button. Now we must sell exactly 10,000 pairs. There are three classic ways to reduce a stock count atomically.

**Option A: atomic decrement (subtract one) in Redis, with a Lua script.**

```lua
-- KEYS[1] = drop42:stock:{s03}
local left = tonumber(redis.call('GET', KEYS[1]) or '0')
if left <= 0 then return -1 end
return redis.call('DECR', KEYS[1])
```

This is fast (under a millisecond) and atomic. But Redis copies data to its backup **later** (asynchronous). Say the main server fails just after a `DECR`. The backup that takes over may not have it. Then the counter is too high, and you could oversell by the number of lost writes. For example, five lost writes could mean five pairs too many.

**Option B: conditional update (change only if a rule is true) in Cosmos DB (patch with a filter).**

```csharp
// Shape only. Succeeds only while remaining > 0; otherwise 412 Precondition Failed.
await buckets.PatchItemAsync<StockBucket>(
    id: "drop42-s03", partitionKey: new PartitionKey("drop42-s03"),
    patchOperations: new[] { PatchOperation.Increment("/remaining", -1) },
    requestOptions: new PatchItemRequestOptions { FilterPredicate = "FROM c WHERE c.remaining > 0" });
```

This is durable (safe if a server fails) and atomic per document. But one document is one busy logical partition. So you must spread stock across many bucket documents in different partitions.

**Option C: conditional update in Azure SQL.**

```sql
UPDATE dbo.Stock SET Remaining = Remaining - 1
WHERE DropId = @dropId AND Bucket = @bucket AND Remaining > 0;
-- @@ROWCOUNT = 1 → you got one; 0 → empty
```

This is durable and simple. But every request for the same row **waits for the row lock** (only one can change the row at a time). So one busy row can handle only a limited number of updates a second.

| Option | Atomic? | Safe in a failover? | Speed on one busy item | Notes |
|---|---|---|---|---|
| A. Redis Lua | Yes | **No** (copies later) | Very high | Perfect as a **gate**, unsafe as the **truth** |
| B. Cosmos DB conditional patch | Yes | Yes | Limited per logical partition: split into buckets | Great if you already use Cosmos DB |
| C. SQL `UPDATE … WHERE Remaining > 0` | Yes | Yes | Limited because requests wait for the row lock: split into buckets | Simple, familiar |
| **D. SQL slot rows + `READPAST`** | Yes | Yes | **High**: buyers never wait for each other | PulseStream's choice |

**Option D: claim a free row, and skip rows that others have locked.** Instead of 1 counter, there are 10,000 rows. Each claim takes the first free row that **nobody else is using right now**:

```sql
-- Claim one free slot for this user. READPAST skips rows locked by concurrent claimers,
-- so 2,000 concurrent claims spread across 2,000 different rows instead of queueing on one.
WITH s AS (
    SELECT TOP (1) *
    FROM dbo.DropSlots WITH (UPDLOCK, READPAST, ROWLOCK)
    WHERE DropId = @dropId AND Status = 'Free'
    ORDER BY SlotNo
)
UPDATE s
SET Status = 'Reserved', UserId = @userId, ReservationId = @reservationId,
    ExpiresAt = DATEADD(MINUTE, 10, SYSUTCDATETIME())
OUTPUT inserted.SlotNo;
-- No row returned → sold out (or every free row is momentarily locked: retry once, then report).
-- Unique index on (DropId, UserId) → a second reservation by the same user fails with 2601.
```

**PulseStream's two-layer design:**

1. **The gate (Redis, Option A):** 20 stock shards (parts) of 500, each in a different cluster slot. The user's shard is chosen by user hash. If it is empty, the API tries up to three other shards. When the gate says no, the request ends in under a millisecond. When the **total** reaches zero, the controller sets `soldOut: true` in `state.json`, and apps stop calling.
2. **The truth (SQL, Option D):** only requests that pass the gate reach SQL. SQL claims a real row inside a transaction (a group of steps that all succeed or all fail), together with the order and an outbox message.

The two layers as one request path:

```mermaid
flowchart TB
  buy["Admitted user taps Buy"] --> idem{"Idempotency key<br/>seen before?"}
  idem -->|"yes"| same["Return the same reservation"]
  idem -->|"no"| gate{"Fast gate: a unit left<br/>in my shard or 3 others?"}
  gate -->|"no, under 1 ms"| sold["Sold out"]
  gate -->|"yes"| claim{"SQL claims a free row<br/>UPDLOCK, READPAST"}
  claim -->|"row claimed"| ok["Slot + order + outbox<br/>in one transaction"]
  claim -->|"no free row"| back["Return the unit to the gate"]
  back --> sold
  claim -->|"unique index error 2601"| dup["Return the unit<br/>already reserved"]
  ok --> pay["Reserved, 10 minutes to pay"]
```

> **Aha!** Redis can be wrong.
>
> - After a failover, it might say "3 left" when there are none. This affects only a few writes. SQL catches every such error, because there is no row to claim.
> - It can also say "0 left" when a reservation has just expired. The expiry worker fixes that by adding the stock back to the gate.
>
> **Redis protects SQL from load. SQL protects customers from overselling.**

```csharp
// Shape only.
public async Task<ReserveResult> ReserveAsync(CheckoutPass pass, Guid idempotencyKey, CancellationToken ct)
{
    // 1. Idempotency: a retry with the same key returns the same reservation.
    if (await _orders.FindByReservationIdAsync(idempotencyKey, ct) is { } existing)
        return ReserveResult.From(existing);

    // 2. Fast gate: try the user's shard, then up to three others.
    if (!await _gate.TryTakeAsync(pass.DropId, pass.UserId, maxShardsToTry: 4))
        return ReserveResult.SoldOut();

    // 3. The truth: claim a slot, create the order and the outbox message in ONE transaction.
    try
    {
        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        var slot = await _slots.ClaimAsync(pass.DropId, pass.UserId, idempotencyKey, ct);   // the READPAST SQL above
        if (slot is null)
        {
            await tx.RollbackAsync(ct);
            await _gate.ReturnAsync(pass.DropId, pass.UserId);    // keep the gate honest
            return ReserveResult.SoldOut();
        }
        _orders.Add(DropOrder.AwaitingPayment(idempotencyKey, pass, slot.Value));
        _outbox.Add(new ReservationCreated(idempotencyKey, pass.UserId, slot.Value));        // Messaging Ch 3
        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return ReserveResult.Reserved(idempotencyKey, slot.Value, _payments.HostedPageUrl(idempotencyKey));
    }
    catch (SqlException ex) when (ex.Number is 2601 or 2627)      // unique index: one pair per user
    {
        await _gate.ReturnAsync(pass.DropId, pass.UserId);
        return ReserveResult.AlreadyReserved();
    }
}
```

**Worked example: one counter row versus 10,000 slot rows.**

- Say each claim holds its row lock for about 5 ms (illustrative: the update, the order insert and the commit, which saves it).
- Then one `Stock` row handles at most about **200 claims a second**.
- So 2,000 a second would queue up and time out.
- With slot rows and `READPAST`, 2,000 claims at once each take a different row.
- The limit is then the database's CPU and log, not one lock.

> **Boundary check:**
>
> - `READPAST` works only in `READ COMMITTED` or `REPEATABLE READ`. A session using `SNAPSHOT` or `SERIALIZABLE` gets an error instead (check the current docs and [Databases · Concurrency — Isolation levels](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow)).
> - "No row returned" can mean "every free row is locked right now", not "sold out". Retry once before you say sold out.

**Edge cases and exceptions:**

- **`SaveChanges` fails for another reason** after the gate said yes. The gate has now lost one unit that it should not have lost. The resync (matching again) after the Drop and the expiry worker put it back. Do not add clever fix-up code on the busy path.
- **Two retries at once with the same idempotency key** both pass step 1 and reach SQL. The unique index on user refuses the second one. It returns `AlreadyReserved`. The app reads the reservation back and shows the same one.

> **Mini-challenge:** find the bug. A contractor "simplifies" the claim into `SELECT TOP (1) SlotNo FROM dbo.DropSlots WHERE Status = 'Free'`, followed by `UPDATE dbo.DropSlots SET Status = 'Reserved' ... WHERE SlotNo = @n`, with no hints.

<details><summary>Answer</summary>

It is the hoodie bug again. Two requests can read the same free slot before either one updates it. Both "reserve" it. The second update overwrites the first, with no error.

There are two fixes:

- keep `UPDLOCK, READPAST` in one statement; or
- add `AND Status = 'Free'` to the `UPDATE` and check `@@ROWCOUNT` (the number of rows changed).

More in [Databases · Concurrency — The atomic reserve](#db-concurrency/h-7-the-atomic-reserve-and-the-batched-expiry).

</details>

### Deep dive 4: payment, expiry and the reserve → pay → confirm saga

The checkout is a short **saga** ([Services Chapter 5](#services-resilience)). It is a chain of local steps. Each step has a compensation (an action that undoes it).

**The everyday analogy:** a hotel holds a room on your card until 18:00. If you do not arrive, the room is given up. If the card machine froze while you paid, the hotel does not give your room away until the bank says what happened.

```mermaid
sequenceDiagram
  participant K as Raju's app
  participant API as Drop API
  participant SQL as Azure SQL
  participant PSP as Payment provider
  participant SB as Service Bus
  participant OW as Order worker
  K->>API: Reserve (idempotency key)
  API->>SQL: Claim slot + order + outbox
  API-->>K: Reserved, pay within 10 min
  K->>PSP: Pay on hosted page
  PSP-->>SB: Signed webhook "succeeded" via receiver
  SB->>OW: PaymentSucceeded
  OW->>SQL: Slot Sold, order Paid (idempotent)
  OW-->>K: Push: order confirmed
```

| Step | Action | Compensation (undo) |
|---|---|---|
| 1 | Claim slot (Reserved), create order (AwaitingPayment) | Release slot (Free), cancel order |
| 2 | Customer pays on the provider's hosted page. Reference = reservation ID. | Refund (only if paid but we cannot confirm the order) |
| 3 | Webhook → Service Bus → worker marks slot Sold, order Paid | None needed: after this step we do not go back |

**Idempotency everywhere.** The reservation ID is the idempotency key for the payment, for handling the webhook and for updating the order ([Messaging Chapter 2](#messaging-delivery)). The webhook receiver does only two things. It checks the signature.

Then it puts the message on Service Bus (a message queue) with `MessageId = provider event ID`. So if the provider sends a message twice, the copy is removed.

> **Why Service Bus for payment events, and not Event Grid?** Each event is money, and the worker must finish it. Service Bus locks the message, tries again and puts a broken one aside. The worker takes the next one when it's ready. Event Grid pushes at its own speed and stops after 24 hours at most. **I'd change when** the event is only news and a lost one does no harm. [Duel in detail](#why-events/h-event-grid-or-service-bus)

**Expiry.** An expiry worker runs every 5 seconds:

1. Find slots with `Status = 'Reserved' AND ExpiresAt < now`.
2. **Before releasing**, ask the payment provider about the payment for that reservation. If the result is unknown (the provider timed out), mark the slot `PaymentUnknown`. **Do not release it** until you know the result.
3. If it is surely unpaid, set the slot to Free, cancel the order, and return one unit to the Redis gate.
4. Tell the admission controller. The released units let it bring in more people from the waiting room (the "second chance").

So one slot row moves through these states:

```mermaid
stateDiagram-v2
  [*] --> Free: slot rows created before the Drop
  Free --> Reserved: claimed with READPAST
  Reserved --> Sold: payment webhook, order Paid
  Reserved --> Free: expired and definitely unpaid
  Reserved --> PaymentUnknown: expired, provider timed out
  PaymentUnknown --> Sold: provider confirms payment
  PaymentUnknown --> Free: provider confirms no payment
  Sold --> [*]
  note right of Free: every release returns one unit to the Redis gate
```

"The payment timed out," says Amit. "Do we give the pair to the next person?"

"Not yet," says Nisha. "We don't know if the money moved."

> **Watch out!** The most costly bug in flash sales is this: "the payment timed out, so we released the pair, and then the payment succeeded". Now you have charged someone for a pair that you sold to another person. A timeout is **not** a failure. It means **unknown**. Keep the slot until you know.

**Worked example: a payment that times out.**

1. A shopper reserves at 18:00:09 and pays at 18:09:50.
2. The provider's reply times out.
3. At 18:10:12 the expiry worker asks the provider. That also times out, so slot 6,201 becomes `PaymentUnknown`.
4. At 18:12 the provider confirms success. The slot becomes `Sold`.

Nobody else was ever offered that pair.

> **Boundary check:** a compensation is not a rollback (which removes the change as if it never happened). The customer sees a refund. It takes days to arrive and it damages trust. The design needs few compensations because it keeps unsure slots, not because it refunds quickly. ([Services · The Saga pattern](#services-resilience/h-the-saga-pattern) explains the general idea.)

**Edge cases and exceptions:**

- **Webhooks arrive in the wrong order** ("failed" for the first card try arrives after "succeeded" for the second). Never apply them without checking. Read the final payment state from the provider again before you change the slot.
- **Many `PaymentUnknown` slots at once** (a problem at the provider) can make the Drop look sold out while pairs are unsold. This is acceptable for some minutes. Reconciliation releases them once the provider answers.

### Deep dive 5: bots, scalpers and fairness

Bots do not need to beat your rate limiter. They only need to look like 5,000 people. So the defence is to make each fake person **expensive** and **easy to find**.

| Layer | Control | Stops |
|---|---|---|
| Pre-registration | Checked phone, saved payment method, account age or purchase history | New accounts made only to be thrown away |
| One entry per… | Per user, per payment method, per phone number, per device | One person running 50 accounts with one card |
| Edge | Front Door WAF (web firewall) bot protection, managed rule sets, rate limits per IP on `/join` and `/admit`, a JavaScript challenge action where available (check current WAF support) | Floods of scripted requests, known bad IP ranges |
| The lottery | Join time gives no advantage | Speed bots and people who refresh at 17:59:59.900 |
| Checkout pass tied to a device | Pass works only on the device or session that was let in | Selling or sharing entry links |
| After the Drop | Fraud review of orders (shared addresses, card BINs, which are the first digits of a card, and device fingerprints). Cancel and offer again to the waiting list. | Whatever got through |

> **Aha!** The lottery is your strongest protection against bots, and it costs nothing while running. A bot's main advantage is speed. For example, a program that clicks one millisecond after 18:00:00 wins nothing by it. When speed does not matter, bots are just more lottery tickets. And pre-registration makes extra tickets expensive.

> **Boundary check:** every control sometimes blocks honest people by mistake (false positives).
>
> - Two siblings who share one tablet look like one person with two accounts.
> - A family that shares one card hits "one entry per payment method".
>
> Decide which of these you accept. Give a clear message and a way to appeal, not a silent loss.

### Deep dive 6: the thundering herd at 18:00:00

**The everyday analogy:** the start of a match. However early the gates open, most fans arrive in the last ten minutes. So the staff are ready an hour before.

Even with a lottery, there is still a spike, because of how people behave: they open the app at 17:59 and leave it open. This is who handles each wave of load:

| Moment | What apps do | Who handles it |
|---|---|---|
| 17:45 → 17:59 | Load the static page, join | Edge (page); API (joins, about 5,600/s, 33,000/s in the last minute) |
| 17:59 → 18:00 | Read `state.json` every 2 s | Edge only |
| 18:00 → 18:00:10 | Up to 20,000 admits and claims | API + Redis + SQL (2,000/s) |
| 18:00:10 onward | `soldOut: true` | Edge only |
| 18:00 → 18:10 | Payments and webhooks | Provider + Service Bus + worker (under 200/s) |
| 18:10 → 18:20 | Expired holds → second-chance entries | A small number |

Three more ways to break up the rush:

- **Jittered polling** (adding a random delay). Apps read `state.json` every 2 seconds **plus a random 0–500 ms**. So 5 million apps do not all ask at the same moment.
- **Scaling up in advance.** KEDA (the autoscaler) reacts in seconds, but the rush arrives in milliseconds. So the Drop pipeline raises Container Apps `minReplicas` (the smallest number of copies) 30 minutes before the Drop. It lowers it an hour after.
- **Warming everything up.** Open Redis connections, fill SQL connection pools, purge and cache the Drop page again, and prepare DNS and TLS sessions at the edge.

"So from 17:30 we pay for servers that do almost nothing?" asks Meera.

"Yes," says Suresh. "That is the price of not crashing at 18:00:04 again."

> **Boundary check:** scaling up early does not help a part that cannot add more copies (the single SQL primary, the main server). Scale up the parts that keep no state. Protect the parts that keep data with admission control.

### Deep dive 7: one global inventory, or one per region?

PulseStream runs in three regions. Where does the stock live?

| Model | How it works | Pros | Cons |
|---|---|---|---|
| **One global pool** in one region | All claims go to the SQL database in Central India | Simple and exact. No moving stock between regions. | Claims from Europe and the US travel between regions (roughly 150–250 ms) |
| **A share per region** | EU 3,000, US 3,000, India 4,000, shares adjusted after 5 minutes | Local claims, fast | Unfair: one region sells out while another has stock. Needs logic to move stock. |
| **Writes in many regions** (Cosmos DB, last-writer-wins) | Every region subtracts on its own | Fast | **Oversells.** Two writes at the same time in two regions both "win". Never use LWW (last-writer-wins) for stock. |

PulseStream chooses **one global pool**. The claim is **one call for each shopper who is let in**. So an extra 200 ms is not noticed next to a payment page. For example, a fan in Germany needs much longer than that to find their card. The waiting room, `state.json`, the static page and the rest of the API stay in each region.

If the primary region fails during the Drop, the Drop **pauses** (phase `paused` in `state.json`) while SQL switches to its backup in another region. A paused Drop is embarrassing, but overselling is worse. ([Chapter 11](#sd-multi-region) covers this trade-off in general.)

Only the claim travels to India. Everything else stays in the shopper's own region:

```mermaid
flowchart TB
  subgraph EU["Europe region"]
    euapi["Container Apps<br/>Drop API"]
    eur["Azure Managed Redis<br/>waiting room"]
  end
  subgraph US["US region"]
    usapi["Container Apps<br/>Drop API"]
    usr["Azure Managed Redis<br/>waiting room"]
  end
  subgraph IN["Central India, primary"]
    inapi["Container Apps<br/>Drop API"]
    inr["Azure Managed Redis<br/>waiting room"]
    sqlp[("Azure SQL Database<br/>the one global slot pool")]
  end
  geo[("Geo-secondary")]
  euapi --> eur
  usapi --> usr
  inapi --> inr
  euapi -->|"claim, roughly 150 to 250 ms"| sqlp
  usapi -->|"claim, roughly 150 to 250 ms"| sqlp
  inapi -->|"local claim"| sqlp
  sqlp -.->|"failover, Drop paused meanwhile"| geo
```

> **Watch out!** "Can we not just use Cosmos DB multi-region writes for stock?" is a common interview trap. Last-writer-wins solves a clash by **throwing away** one write. For a counter, this means **losing a subtraction**. Anything that must never go below zero needs a single writer (or a design with no clashes).

> **Mini-challenge:** the EU team asks for a share per region "just for this Drop", with 3,000 pairs kept for Europe. Europe sells out in 4 seconds. India still has 900 pairs at 18:01. What went wrong, and what would you offer?

<details><summary>Answer</summary>

The demand did not match the shares. So fairness broke between regions. Moving stock between them now needs logic that nobody has tested.

Offer the single global pool (the extra 150–250 ms is not noticed). If delay truly matters, offer a small stock buffer in each region, refilled from the global pool every few seconds. The global pool is still the only truth.

</details>

### Deep dive 8: when Redis fails in the middle of the Drop

"It is 18:00:05, and Redis is gone," says Suresh. "Do we stop the Drop?"

"No," you say. "Things get slower, but never wrong."

Azure Managed Redis runs with a replica (a backup copy; across zones if you choose). If the main server fails, the replica takes over within seconds. This is what PulseStream does during those seconds and after:

| What Redis does | If Redis is unavailable | If it lost recent writes |
|---|---|---|
| Lottery histogram | Controller keeps the **last threshold** and raises it on a timer (entry is a bit less exact) | A few joins are missing from the histogram. Entry is slightly off. No harm. |
| Threshold | Apps keep reading `state.json`. The controller also saves the threshold in SQL every second. | Built again from SQL |
| Stock gate | API **skips the gate** and goes straight to SQL, protected by a limit inside each instance of 50 claims at once | Gate says "some left" when there are none → SQL says no |
| Checkout passes | Check only the signature on the pass (it holds all the data it needs) | A user might get a second pass. The unique index still allows only one pair. |

After recovery, a resync job sets each stock shard from SQL's count of free slots.

**Worked example: Redis fails over at 18:00:05.**

1. The gate cannot be reached for a few seconds.
2. There are 120 API copies, each limited to 50 claims at once.
3. So SQL could get up to **6,000** claims at the same moment. We planned for 2,000, spread over a whole second.

Check this against the database's worker limit for your tier (check the current docs). Lower the limit per instance if needed. The admission rate should be the real limit, not the gate.

> **Aha!** This is why you design Redis as a **speed helper**, never as the **only** place where a fact is kept. Every Redis key in this design can be built again from SQL or calculated again.

### What a second region must copy from the cache

A second region is there for the day the first one fails. Copying the whole cache to it costs money every day. So sort the cached data first.

Think of moving house in a hurry. You carry your passport. You don't carry milk, because a shop near the new house sells it.

Ask two questions about each kind of key: can we build it again, and how long would that take?

| Kind of data | Example | In the other region |
|---|---|---|
| A copy of the database, quick to load | Product details | Load on demand or warm it first |
| A copy that is slow to build | Large precomputed lists | Copy it, or build it on both sides |
| Lives only in the cache, loss is acceptable | Sessions | Often let users sign in again |
| Lives only in the cache, loss is not acceptable | A value saved nowhere else | Move it to a database, or replicate it |

Then compare with your **recovery time objective (RTO)**, the longest outage the business accepts. If the RTO is 30 minutes and a rebuild takes 5, don't pay to copy it. An empty cache also sends all traffic to the database. So rehearse a cold start and limit how many requests reach the database while the cache fills.

Replication isn't a backup. A wrong write or delete is copied too. And counters need care: with two-way replication, two regions can both sell the last item before they hear of each other. Keep the real count in the database, and after failover reload the Redis gate from it.

### Deep dive 9: reconciliation after the Drop

**The everyday analogy:** a shop counts its cash at closing time. The receipts, the cash drawer and the card machine's report must all agree. You find out tonight, not at the end of the month.

"The design cannot oversell," says Rajesh. "So why do we still count?"

"Because of the money," says Nisha. "Somebody may have paid twice. The slots alone don't show that."

After the Drop, three records must agree: SQL slots, SQL orders, and the payment provider's settlement report (its list of money paid).

1. Every **Sold** slot has a **Paid** order and a **captured** payment (money actually taken).
2. Every captured payment matches exactly one Sold slot. Any extra captured payment (paid twice, or paid after release) → automatic refund and an apology email.
3. Every **PaymentUnknown** slot is solved within 24 hours by asking the provider.
4. The number of Sold slots ≤ 10,000. (The design makes this always true. Checking it anyway is cheap.)

A nightly reconciliation job does this for every Drop, and the results appear on the Drop dashboard. **If reconciliation ever finds an oversell, it is a Sev 1** (the most serious kind of incident), because the design says it cannot happen.

**Edge cases and exceptions:**

- **The settlement report arrives the next day.** Run a first check at 18:30 against the provider's API, and a final check when the report arrives.
- **Partial captures or currency rounding** can make amounts differ by very small sums. Match on reservation ID first. For example, `r_9c1` is still Raju's order, even if the two amounts differ by a tiny sum. Then compare amounts with a stated allowed difference.
### Safety stock and holds that expire by themselves

**Keep a safety stock.** A stock number for a physical place is always a little wrong. Somebody may be holding the item, one may be lost, or a return may not be booked yet. The Drop's 10,000 rows are exact because only the system takes stock. A creator's pop-up shop that sells both at a counter and online isn't like that. So don't offer the last one or two units of a shop online. Treat an online order for a shop as a request: staff find the item and confirm within a set time, or the order moves to another place. Show stock per place, because three units in total may be one in each of three cities. The price is a few lost sales. Measure cancelled orders per shop and set each reserve from that.

**Let time free a hold.** If a slot becomes free only when a background job runs, a stopped job blocks the stock. Instead, define free by the data itself: the slot is `Free`, or it is `Reserved` and its time is over. Check this in the same statement that claims it.

This claim takes one slot, whether it was never held or its hold has ended.

```sql
UPDATE TOP (1) dbo.DropSlots WITH (ROWLOCK, READPAST)
SET Status = 'Reserved', UserId = @user,
    ReservationId = @reservation,
    ExpiresAt = DATEADD(MINUTE, 10, SYSUTCDATETIME())
WHERE DropId = @drop
  AND (Status = 'Free'
       OR (Status = 'Reserved' AND ExpiresAt < SYSUTCDATETIME()));
```

One changed row means success. Zero rows means nothing is left. Use the database's clock, because web servers can differ. Slots marked `PaymentUnknown` stay out, since money may have moved. The expiry job can stay to tidy rows and to clear an old `UserId`. To test it, stop the job and check that ended holds still sell.

### When traffic jumps but sales do not

Requests are ten times higher on an ordinary day, and sales are flat. More servers may help for a while. But you don't yet know what you're feeding.

A shop with a long queue should first look who is standing in it. They may not be buyers.

Requests can grow without more customers:

- A **bot** (an automatic program) reads your pages again and again.
- A new app version calls too often, or retries without waiting.
- One service fails, and every caller repeats the request.
- A cache stopped working, so work that was hidden now reaches your servers.

So ask these questions first:

1. Which paths grew? All of them, or one?
2. Who sends them? Group by client app and version, network, account and country.
3. Did successful actions grow too, such as sign-ins and orders?
4. Do the same requests repeat, and after which error?
5. What changed: a release, a setting, a partner, a campaign?

Then act on the cause. Rate limit or block a bot at the edge. Switch off or roll back a bad app setting. Stop retry storms with longer waits, random delay and a retry limit. Fix the cache rule.

Be careful with adding servers. Each new one may open more database connections, so a weak database falls faster. Watch the database first. Add capacity only as far as the part behind it can take.

For example, suppose one app version makes 80% of the calls, all to the same status path. These numbers are for illustration. You limit that path for that version and fix the app. No new servers are needed.

## Step 7 · Bottlenecks, failure modes and scaling to 10×

"What breaks first?" asks Meera.

"My bet is the first row," says Suresh. "One wrong setting at the edge, and more than two million requests a second reach our origin."

| Failure | What happens | What we do about it |
|---|---|---|
| Edge setting mistake: `state.json` not cached | 2.5 million requests/s reach the origin | Load-test the **edge path**, not only the origin. Alert on origin requests for `state.json`. |
| SQL primary failover during the Drop | Claims fail for tens of seconds | Phase `paused`. Apps wait. Start again when healthy. |
| Payment provider slows down | Payments take minutes, and reservations get close to expiry | Extend the expiry automatically when the provider is slow. Never release on a timeout. |
| Flood of webhooks or repeats | The same event is delivered many times | Signature check, Service Bus duplicate detection, a worker that is safe to repeat |
| Bot wave on `/join` | Joins shoot up, many from one ASN (one network owner) | WAF rate rules, challenge, limits per device and per payment method |
| Clock differences | Users see different countdowns | `serverTime` in `state.json`. Only the server threshold controls entry. |
| One very busy Redis shard | That shard's CPU is at 100% | 16 histogram buckets and 20 stock shards, with hash tags that spread them across servers |

**At 10× (50 million joiners, 100,000 pairs):**

- The edge-cached `state.json` still sends the origin only about 100 requests a second. **The design does not care** how many people wait.
- Joins rise to about 330,000 a second in the last minute. Spread the join API across all regions. Open the join window earlier (30 minutes) to spread out the load.
- 100,000 slot rows with `READPAST` claims at 20,000 a second: split the slots across several databases by **slot range**. Each database owns a range, and the gate sends each claim to the right one. Or move the slot table to Hyperscale. Test it.
- Payments rise to 1,000–2,000 a second. This is now the provider's problem as much as ours. Agree the capacity with them, or release the pairs in several waves.

> **Mini-challenge:** at 10×, which part would you load-test first, and why not the edge?

<details><summary>Answer</summary>

Test the slot claims at 20,000 a second and the payment provider first.

The edge cost does not grow with the number of people (the origin still gets about 100 status requests a second). But claims and payments grow with the number of **pairs**. Both of them depend on a single writer or an outside limit.

</details>

## The Azure blueprint

Read the last column first. The service names are the easy part. The settings decide how the evening goes.

| Need | Azure service | Settings that matter |
|---|---|---|
| Edge, static page, state cache, bot defence | **Azure Front Door Premium + WAF** | Long cache for static files. `max-age=2` for `state.json`. Rate-limit rules on `/join` and `/admit`. Bot protection rule set. |
| Static files | **Blob Storage** (static website) as a Front Door origin | File names with versions, so a new release never mixes with old cached files |
| Drop API, controller, workers | **Azure Container Apps** | The pipeline raises `minReplicas` before the Drop. KEDA scales the order worker on Service Bus. |
| Waiting room, gate, passes | **Azure Managed Redis** | Clustered and copied across zones. Hash tags to spread shards. |
| Stock and orders | **Azure SQL Database** (Business Critical or Hyperscale) | Copied across zones. Geo-replica / failover group. `READPAST` claims. |
| Payment events | **Azure Service Bus Premium** | Duplicate detection. Alert if the DLQ (queue of failed messages) is above 0. |
| Customer sign-in | **Microsoft Entra External ID** (check current product status) or the identity provider you already use | Pre-registration requires a checked phone |
| Load and chaos (failure tests) | **Azure Load Testing**, **Azure Chaos Studio** | Practise the rush, Redis failover, SQL failover, a slow provider |
| Monitoring | **Application Insights**, **Azure Monitor**, workbooks | Origin RPS (requests per second), gate rejections, claims/s, reservations, payments, expiries, oversell check |

> **Why Container Apps for the Drop API, and not App Service?** Look at the number: the pipeline starts 120 copies before the Drop, and up to 400 are allowed. A Premium plan of App Service ends at 30 instances. Container Apps goes up to 1,000 copies, and the order worker scales from its queue. **I'd change when** the Drops are small and one web app does everything. [Duel in detail](#why-app-service/h-app-service-or-container-apps)

```mermaid
flowchart TB
  subgraph EDGE["Front Door Premium"]
    WAF["WAF: bots, rate rules"]
    CACHE["Cache: Drop page 1 h,<br/>state.json 2 s"]
  end
  subgraph APP["Container Apps, pre-scaled"]
    JOIN["Join + admit API"]
    RES["Reservation API"]
    CTL["Admission controller"]
    WRK["Order + expiry workers"]
  end
  subgraph DATA["Data"]
    RED["Azure Managed Redis"]
    SQLDB["Azure SQL<br/>slots, orders, outbox"]
    SBQ["Service Bus Premium"]
    BLOB["Blob static site"]
  end
  WAF --> CACHE
  CACHE --> BLOB
  CACHE --> JOIN
  CACHE --> RES
  JOIN --> RED
  RES --> RED
  RES --> SQLDB
  CTL --> RED
  CTL --> SQLDB
  SBQ --> WRK
  WRK --> SQLDB
  WRK --> RED
```

This pipeline step scales up before the Drop:

```bash
# Shape only: run from the Drop runbook pipeline at T-30 min, reversed at T+60 min.
az containerapp update -n drop-api -g rg-drops \
  --min-replicas 120 --max-replicas 400

az containerapp update -n drop-order-worker -g rg-drops \
  --min-replicas 20 --max-replicas 60
```

To cache `state.json` for exactly 2 seconds, use a Front Door rule set with a **route configuration override**: cache behaviour "override always", duration `00:00:02`, for the path `/drops/*/state.json`. (Check the current action names of the rules engine in the docs. The idea is what matters: a short, forced cache on one tiny shared file.)

> **Boundary check:** "override always" ignores any `Cache-Control` that the origin sends. So you cannot fix a wrong rule from the app. Give the rule set a version with the Drop. One day before (T-1 day), check the cache hit ratio (share of requests the cache answers) from several places.

### Production guardrails

"And if everything goes wrong at once?" asks Rajesh.

"Then we use the kill switch," says Suresh. "One word in `state.json` stops all entry: `paused`."

- [ ] The stock truth lives in SQL slot rows. Nothing else can sell a pair.
- [ ] A **unique index** enforces one pair per user, not app code.
- [ ] Every Redis key can be built again from SQL. The resync job is tested.
- [ ] `state.json` is cached at the edge. An automatic test checks the cache hit ratio before the Drop.
- [ ] Payment timeouts become `PaymentUnknown`, never "release".
- [ ] Reservation, payment and webhook steps are safe to repeat, using the reservation ID as the key.
- [ ] `minReplicas` is raised before the Drop, and connection pools are warm.
- [ ] A **kill switch** (emergency stop): phase `paused` in `state.json` stops all entry at once.
- [ ] Reconciliation runs after every Drop. Any oversell pages (urgently alerts) Suresh's on-call person.

### Plan the weeks before a big sale

"Ten times more traffic" isn't yet a plan. Turn it into requests per second for each important step: browse, add to basket, claim and pay. Use the peak minute, not the daily average.

A wedding cook does the same. "Many guests" becomes a number of plates for the busiest half hour.

For illustration, a sale six weeks away could look like this:

| When | What you do |
|---|---|
| Weeks 6 and 5 | Estimate the peak per step. Ask marketing about send times. Load test to find the first part that breaks |
| Weeks 4 and 3 | Fix that part, test again, find the next one |
| Week 2 | Rehearse with the whole team, including a failure and a rollback |
| Week 1 | Freeze risky changes. Confirm quotas with your cloud provider |
| The day | Scale up before the start, not after. Watch agreed numbers, with named owners |

Test early because some fixes take weeks, such as a data split or a higher limit from a partner. Test through the same edge and rules that customers use.

Decide what to protect. Checkout and payment come first. Write down which features you switch off under pressure, such as recommendations, and try the switches before the day.

Plan for more people than expected. A **waiting room** holds visitors and lets them in at a rate you know you can serve. A clear queue page is better than a site that fails for everyone.

The common mistake is to test each service alone and never the whole journey.

## The Drop day runbook

A **runbook** is a written list of steps and owners. This one covers the days before, during and after the sale.

T means the time of the Drop. So T-7 days is 7 days before it.

| Time (IST) | Who | Action |
|---|---|---|
| T-7 days | Suresh, you | Full practice with Azure Load Testing: 50,000 joins/s, 5,000 claims/s, edge `state.json` at 2.5M requests/s from many places. Chaos Studio: Redis failover and SQL failover during the test. |
| T-3 days | Nisha | Create 10,000 slot rows. Check the counts. Practise reconciliation on a test Drop. |
| T-1 day | Ritu | Front Door: Drop page published and cached. `state.json` rule checked. WAF rules in prevention mode (they block, not just log). |
| T-1 h | Rajesh's team | Pre-registration closes. The final number of people is shared with SRE. |
| T-60 min | Everyone | No deploys for any PulseStream service. War room (shared incident room) open. Dashboards on the wall. |
| T-30 min | Pipeline | Scale up Container Apps. Raise SQL and Redis capacity if needed. Warm the pools. Load the Redis gate from SQL. |
| T-15 min (17:45) | Controller | Phase `joining`: Join button goes live |
| T-1 min | War room | Check: join rate, edge hit ratio for `state.json`, error rate, Redis CPU |
| 18:00:00 | Controller | Phase `admitting`: threshold starts to rise |
| 18:00:10 (about) | Controller | Gate total reaches zero → `soldOut: true` |
| 18:00 → 18:10 | Amit | Watch payments, webhooks, DLQ depth (number of messages in it, must be 0), PaymentUnknown count |
| 18:10 → 18:20 | Controller | Expired holds release pairs. Second-chance entries from the waiting room. |
| 18:30 | Nisha | First reconciliation: Sold slots vs paid orders vs provider |
| T+60 min | Pipeline | Scale back down. Allow deploys again. |
| T+1 day | You | Blameless review (no one is blamed): what almost broke, and what we will change next Drop |

"No deploys for any service?" asks Amit. "My fix is for chat. It has nothing to do with the Drop."

"It can wait until T+60 minutes," says Suresh. "I want only one thing to change tonight: the stock."

> **Production war story:** this was in an earlier PulseStream test Drop (illustrative).
>
> - The load test passed very well, because it sent traffic to the **origin** directly.
> - On the day, a typing mistake in the Front Door rule meant `state.json` was sent with `no-store` (do not cache).
> - Every app's 2-second check went straight to the origin: about 2 million requests a second.
> - The API autoscaled to its maximum and still crashed.
>
> The lesson: **load-test through the same edge, with the same rules, that customers use.**

## Trade-offs we chose

"You took away 'first come, first served'," says Rajesh. "That was the excitement."

"It was also the rush, and the bots were always first," you say.

So read the **We gave up** column. Somebody in the room wanted each of these things.

| Decision | We chose | We gave up | Why |
|---|---|---|---|
| Order of entry | Random lottery among early joiners | The excitement of "first come, first served" | It is fair. It removes the rush and the bots' speed advantage. |
| Status updates | Shared state cached at the edge, up to 2 s old | Live push | Origin load does not depend on how many people there are |
| Stock truth | SQL slot rows with `READPAST` | The raw speed of memory only | The design makes oversell impossible |
| Fast path | Redis gate in front of SQL | The simplicity of one store | 99%+ of requests are refused in under 1 ms |
| Location | One global stock pool | Fast local claims | Exact counts, no moving stock around |
| Failure behaviour | Pause the Drop if the primary fails | Staying available during failover | For rare goods, being correct matters more than uptime |
| Payment timeouts | Keep them as unknown | Putting pairs back on sale sooner | Never charge for a pair that someone else got |

## Interviewer follow-ups

These questions push on the design. Try to answer each one aloud first.

**1. "Why not just put the orders on a queue and process them one by one? A queue guarantees no oversell."**
It is true that one consumer (worker) that handles a queue in order cannot oversell. But then the rush becomes a **backlog** (a long pile of waiting work). With 5 million requests in a queue, most people wait minutes to learn that they lost. And the queue must still accept millions of writes in seconds.

Queues are very good **after** the reservation (payment events, emails). But the **decision** "did you get one?" should be instant. Turn the losers away early instead of queueing them.

The two designs side by side:

```mermaid
flowchart LR
  subgraph Q["Queue every Buy"]
    q1["5 million Buy requests"] --> q2["Queue takes millions<br/>of writes in seconds"]
    q2 --> q3["One consumer,<br/>in order"]
    q3 --> q4["Most learn they lost<br/>minutes later"]
  end
  subgraph S["Shed the losers early"]
    s1["5 million on the page"] --> s2["Lottery threshold<br/>in state.json at the edge"]
    s2 --> s3["About 2,000 admitted<br/>per second"]
    s3 --> s4["Instant answer,<br/>reserved or sold out"]
  end
```

**2. "Redis says 5 left, SQL says 0. What does the user see, and how do you fix the difference?"**
The user passes the gate. The SQL claim finds no free row, and the user correctly gets "sold out". The API returns the unit to the gate (or the resync job sets the shard to SQL's count of free slots).

While the difference lasts, it costs one wasted trip to SQL per user. It can never be bigger than the number of lost Redis writes.

**3. "A user's payment succeeds 11 minutes after the reservation, after it expired. What happens?"**
In this design, the slot cannot be released while the payment status is unknown. So the expiry worker would have asked the provider first.

The provider may truly report that the payment completed after release (a bug at the provider). Then reconciliation finds a captured payment with no Sold slot and **refunds it automatically**. There may still be a free slot (someone else's reservation expired). Then the business could offer it to this user instead of a refund.

**4. "How do you stop one person running 200 accounts?"**
Make each account expensive: checked phone, saved payment method, account age or purchase history. Allow one entry per phone and per payment method (stored hashed, that is, scrambled). Take a device fingerprint at join.

After the Drop, group orders by shipping address, card BIN and device. Cancel the suspicious group and offer the pairs to the waiting list. No single control is perfect. Together they make fake-account farming not worth the money.

**5. "The Drop is global. Is the lottery not unfair to people for whom 18:00 IST is 4 a.m.?"**
That is a product decision, not an engineering one. But engineering can offer options:

- regional Drops at a local evening time, each with its own share of pairs; or
- a longer join window (for example, 24 hours of pre-registration, with the lottery at the Drop time), so nobody has to be awake at the exact moment.

The lottery does not reward speed, so people can join and go back to sleep.

**6. "What is the single most important load test?"**
The **edge path under a fake rush**. This means millions of `state.json` reads a second from many places, through Front Door with production rules, plus the burst of joins in the last minute. Tests on the origin alone are needed but not enough. The edge is what saves you.

**7. "How would this change if each user could buy up to three pairs?"**
Claim up to three rows in one statement (`TOP (@qty)`) inside the same transaction. Change the rule from "one row per user" to "at most three rows per user". Enforce it in one of two ways:

- a counter row per user, updated in the same transaction; or
- a check before claiming, inside a serializable section (only one at a time) for that user.

The gate takes `@qty` units. Expiry and refunds work row by row.

**8. "Could you do this without Redis at all?"**
Yes, at PulseStream's size. Admission control and the edge cache already cut claims to about 2,000 a second, and SQL slot claims can handle that. Redis is useful because it answers 99% of the "no" cases in under a millisecond. It also protects SQL from mistakes in admission control. If you remove it, keep the limit on claims at once in front of SQL, and depend more on `soldOut` in `state.json`.

## Check your understanding

**1. Why can the design never oversell, even if Redis is wrong?**

<details><summary>Answer</summary>

Each sale claims one of exactly 10,000 slot rows in SQL. Redis only decides who **tries**. There is no row 10,001 to claim.

</details>

**2. What does `READPAST` give you that a single stock counter row does not?**

<details><summary>Answer</summary>

Buyers skip each other's locked rows instead of queueing on one row. So 2,000 claims a second spread across 2,000 rows.

</details>

**3. A payment times out at 18:09:58. What happens to the slot at 18:10:07?**

<details><summary>Answer</summary>

The expiry worker asks the provider. If the result is still unknown, the slot becomes `PaymentUnknown` and is kept. It is never released.

</details>

**4. Why does caching `state.json` at the edge mean that origin load does not depend on the number of people?**

<details><summary>Answer</summary>

Everyone gets the same answer. So each POP fetches it once every 2 seconds, however many apps ask.

</details>

**5. Lottery or FIFO by join time: which one removes the 17:45:00 rush?**

<details><summary>Answer</summary>

The lottery. FIFO only moves the rush to the moment the join window opens.

</details>

**6. Cosmos DB multi-region writes for stock: yes or no?**

<details><summary>Answer</summary>

No. Last-writer-wins throws away one of two subtractions made at the same time, which means overselling.

</details>
## Key takeaways

- A flash sale is a **ratio problem**: hundreds of losers for each winner, all at once. Make losing cheap.
- **A static page + shared state cached at the edge** means origin load does not grow with the number of people.
- A **random lottery** among early joiners is fairer, removes the 18:00:00 rush, and takes away the bots' speed advantage.
- **Redis is a gate, not the truth.** The truth is a fixed set of slot rows, claimed with `UPDLOCK, READPAST`, so the design makes overselling impossible.
- A payment **timeout means unknown, not failed**. Never release a reservation because of a timeout.
- **Practise through the edge**, with failure tests, and keep a kill switch that pauses the Drop.

## Next steps

- [Case study 3 · Notifications and news feed](#sd-case-news-feed)
- [Chapter 8 · Rate limiting and fault tolerance](#sd-resilience)

## Sources

- Alex Xu and Sahn Lam, *System Design Interview*, Volume 2: chapters on payment systems and hotel reservation (inventory, idempotency, double-booking).
- Martin Kleppmann, *Designing Data-Intensive Applications*: transactions, lost updates, and write skew.
- Microsoft Learn: Table hints in SQL Server and Azure SQL (`UPDLOCK`, `READPAST`, `ROWLOCK`); OUTPUT clause.
- Microsoft Learn: Azure Cosmos DB partial document update (patch) and conditional patch with a filter predicate.
- Microsoft Learn: Azure Front Door caching, rules engine and route configuration override; WAF on Front Door (rate limiting, bot protection).
- Microsoft Learn: Azure Managed Redis high availability and clustering; Redis Lua scripting.
- Microsoft Learn: Azure Container Apps scaling; Azure Load Testing; Azure Chaos Studio fault library.
- Microsoft Learn: Azure Service Bus duplicate detection and dead-letter queues.
- Azure Architecture Center: Queue-Based Load Leveling, Throttling, Compensating Transaction and Saga patterns.
- PulseStream related chapters: [Chapter 6 · Distributed caching](#sd-caching), [Chapter 8 · Rate limiting and fault tolerance](#sd-resilience), [Messaging Chapter 3 · The outbox](#messaging-outbox).
