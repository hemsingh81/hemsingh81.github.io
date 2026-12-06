---
title: Case study 2 · Global flash-sale checkout
track: System Design
date: 2026-12-01
summary: Designing PulseStream Drops, where 5 million people worldwide press Buy on 10,000 limited sneakers at 18:00 IST, without overselling, without melting down, and without letting bots win.
---

## In short

A flash sale is the most violent traffic shape in commerce: **millions of people, one product, one second**. The design problem isn't "process 10,000 orders"; that's easy. It's **absorbing a 5-million-person thundering herd, selling exactly 10,000 items, never 10,001, and doing it fairly**. The answer is a set of ideas that each remove load before it reaches the hard part: a static page at the edge, a virtual waiting room with a lottery, a cheap in-memory gate, and a tiny, authoritative inventory that **cannot** oversell by construction.

> **Related tracks:** [Databases in Depth: Ch 4 · Concurrency, isolation levels, locking and deadlocks](#db-concurrency); [Kubernetes and AKS: Ch 9 · Autoscaling pods, nodes and events](#k8s-autoscaling).

## The story

It's year 5, and PulseStream Drops have become the company's biggest revenue line. Ishaan Kapoor, the CEO, has just signed the deal of the year: a limited sneaker collaboration with Anushka Rathore. **10,000 pairs. One Drop. 18:00 India time on a Saturday.** Anushka announces it to her 40 million followers.

Ira Deshpande, the CTO, calls a meeting in the big room.

"Last month's Drop was 800 hoodies, and it went badly," she says. "The API fell over at 18:00:04. People refreshed. The refreshes made it worse. When it came back, we'd sold **837** hoodies. Thirty-seven people paid for a hoodie that didn't exist. Tanvi spent a week issuing refunds and apologies."

Tanvi Reddy, the database engineer, nods. "The stock check and the stock update were two separate statements. Under load, two requests read 'one left' at the same time. Classic."

Nikhil Bose, the SRE lead, adds the numbers. "Anushka has fifty times the audience of that hoodie creator. Marketing expects **5 million** people on the page at 18:00. If even a third of them press Buy in the same ten seconds, with retries and refreshes, we're looking at well over a million requests a second at the edge."

Ira looks at you. "I want three things. We never sell a pair we don't have. The site stays up for everyone, including people who aren't in the Drop. And it's **fair**: a teenager in Pune on a slow phone has the same chance as a bot farm with fibre. You have three weeks."

> **Aha!** The order count is tiny: 10,000 orders is a slow afternoon for PulseStream. The problem is the **ratio**: 500 people competing for every pair, all at once. Every idea in this design exists to make the 499 losers cheap to turn away.

## Step 1 · Requirements

### Functional requirements

| # | Requirement |
|---|---|
| F1 | A Drop page with the product, a countdown, and a **Join** button that opens 15 minutes before the Drop |
| F2 | Admission to checkout in a **fair, randomised** order among everyone who joined before 18:00:00 |
| F3 | An admitted user can **reserve** one pair (one per person) and has **10 minutes** to pay |
| F4 | Unpaid reservations **expire** and the pairs go back on sale to people still waiting ("second chance") |
| F5 | Clear status at every moment: waiting, your turn, reserved, paid, sold out |
| F6 | Order confirmation, receipt, and shipping hand-off after payment |

### Non-functional requirements

| Property | Target |
|---|---|
| Correctness | **Zero oversell.** Never sell more than 10,000. Never charge someone without a pair. |
| Availability | The rest of PulseStream (feed, video, chat) is **unaffected** by the Drop |
| Fairness | Join time within the 15-minute window gives no advantage; one entry per verified person |
| Latency | Status updates within about 2 seconds; reservation response under 1 second for admitted users |
| Abuse | Bots and scalpers measurably fail (target: under 2% of pairs to flagged accounts) |
| Scale | 5 million joiners; over 1 million requests a second at the edge in the first seconds |

### Out of scope

- Building a payment provider: PulseStream uses an external one through a hosted payment page.
- Shipping and warehouse logistics after the order is confirmed.
- Resale marketplace rules.

## Step 2 · Back-of-the-envelope

### The herd without any protection

```text
people on the page at 18:00          = 5,000,000
share who press Buy in the first 10 s ≈ 100% (everyone came for this)
requests per person in those 10 s    ≈ 3 (click, retry, refresh)
requests in the first 10 seconds     = 15,000,000
average over those 10 seconds        = 1,500,000 requests/s
peak inside the first second         = several million requests/s
```

Even if each request were a cheap 1 ms of CPU, 1.5 million requests a second is **1,500 CPU cores** busy doing nothing but saying "sold out". And the requests aren't cheap: they hit auth, the database and the payment provider.

### Joining the waiting room

```text
join window                          = 15 minutes (17:45 → 18:00)
joiners                              = 5,000,000
average join rate                    = 5,000,000 / 900 s ≈ 5,600 joins/s
last-minute skew (40% join in final 60 s) = 2,000,000 / 60 ≈ 33,000 joins/s
```

Joins are real work (auth, bot checks, one Redis write), but 33,000 a second, spread across regions, is a normal busy day for PulseStream's API tier.

### Status checks while waiting

```text
waiting clients                      = 5,000,000
naive polling every 5 s              = 1,000,000 requests/s to the origin
edge-cached status file, max-age 2 s = each Front Door POP asks the origin once per 2 s
with ~200 POPs                       ≈ 100 origin requests/s
```

> **Aha!** That one line is the whole trick. If the answer to "is it my turn?" is **the same for everyone** (a single number), the CDN can answer 5 million people while the origin answers 100.

### Admission and inventory

```text
pairs                                = 10,000
admission rate (chosen)              = 2,000 people/s
expected conversion of admitted      ≈ 60% (some leave, some fail payment)
admitted until all pairs reserved    ≈ 10,000 / 0.6 ≈ 16,700 people ≈ 8–10 s of admission
reservation calls to the database    ≤ 2,000/s
```

### Payments

```text
reservations to pay                  = 10,000 within the 10-minute window
average payment rate                 = 10,000 / 600 s ≈ 17/s
realistic peak (most pay in first 2 minutes) ≈ 100–200/s
```

Check the payment provider's agreed throughput **before** the Drop, in writing.

### Storage and memory

```text
waiting-room entries in Redis        = 5,000,000 × ~100 bytes ≈ 500 MB
inventory and reservation rows       = 10,000 rows → trivial
orders                               = 10,000 → trivial
```

The data is tiny. **This is purely a load and correctness problem.**

Put the numbers together and you get a funnel: each layer turns away most of the load before it reaches the next one.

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
| **Queue token** | userId, dropId, a random lottery **score**, joinedBeforeStart flag | PulseStream (HMAC or JWT) | Until the Drop ends |
| **Checkout pass** | userId, dropId, device binding, expiry | PulseStream | 10 minutes |

Why two tokens? The queue token proves you're in the lottery; the checkout pass proves it's **your turn**, and it's bound to one device so it can't be passed around a scalper group chat.

## Step 4 · Data model

### Inventory slots (Azure SQL Database), the source of truth

```sql
CREATE TABLE dbo.DropSlots (
    DropId         INT            NOT NULL,
    SlotNo         INT            NOT NULL,      -- 1 .. 10,000
    Status         VARCHAR(12)    NOT NULL,      -- Free | Reserved | Sold | PaymentUnknown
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

> **Aha!** There are exactly 10,000 rows. A reservation **claims a row**. You cannot claim row 10,001 because it doesn't exist. Overselling isn't prevented by careful code; it's **impossible by construction**. Every other layer is about speed, not correctness.

### Orders and outbox (same database)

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
| `drop42:joined:{b07}` | set (16 buckets by user hash) | Dedupe joins; count joiners per bucket |
| `drop42:hist:{b07}` | hash: score band → count | Histogram of lottery scores, to compute the admission threshold |
| `drop42:threshold` | string | Current admission threshold (also published in `state.json`) |
| `drop42:stock:{s03}` | integer (20 shards) | Fast "is anything left?" gate, 500 per shard to start |
| `drop42:pass:{user}` | string, TTL 10 min | One checkout pass per user |

## Step 5 · High-level design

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

The life of one lucky shopper, Kunal in Pune:

1. **17:52.** Kunal opens the Drop page. It's static HTML from the Front Door edge; the origin isn't involved.
2. **17:53.** He taps **Join**. The Drop API checks he's signed in, pre-registered and not a bot, adds him to the waiting room, and returns a queue token with a secret random score, say 0.0021.
3. **17:53 → 18:00.** His app reads `state.json` every 2 seconds (from the edge cache) and shows a countdown.
4. **18:00:00.** The controller starts raising the admission threshold from 0, by about 0.0004 a second (2,000 of 5 million joiners). At 18:00:02 it's 0.0008. At 18:00:06 it reaches 0.0024, and Kunal's app sees `threshold = 0.0024 > 0.0021`: it's his turn, well before the Drop sells out at about 0.004 (18:00:10).
5. His app calls **admit**, exchanging the queue token for a device-bound checkout pass.
6. He taps **Buy**. The API checks the fast Redis stock gate, then **claims one slot row** in SQL. He has a reservation and 10 minutes.
7. He pays on the provider's page. The provider sends a signed webhook; the order worker marks his slot **Sold** and his order **Paid**.

The life of an unlucky shopper is the important part: their app sees `soldOut: true` in `state.json` and **never calls the origin at all**.

## Step 6 · Deep dives

### Deep dive 1: pre-registration and the static Drop page

The cheapest request is the one that never reaches you.

**Pre-registration (days before).** To enter a Drop, an account must have a verified phone number, a payment method on file, and an account age or purchase history above a threshold. Pre-registration closes an hour before the Drop. This does three things: it tells you the **real** audience size (so you can size the system), it moves expensive verification **out of the hot minute**, and it makes bot accounts expensive.

**The static Drop page.** The Drop page is pre-rendered HTML, CSS, JS and images, stored in Blob Storage and served through Front Door with a long cache time and a versioned URL. All dynamic state comes from one tiny file:

```json
{ "phase": "admitting", "threshold": 0.0024, "soldOut": false, "serverTime": "…" }
```

`state.json` is served with `Cache-Control: public, max-age=2`. Every client in the world reads the same file from its nearest edge.

| Approach | Origin load during the herd | Freshness | Complexity |
|---|---|---|---|
| Dynamic page per user | Millions of requests/s | Perfect | Low until it falls over |
| Static page + per-user polling API | About 1 million requests/s | Good | Medium |
| **Static page + shared edge-cached state** | **About 100 requests/s** | About 2 seconds | Low |
| Server push (WebSockets/Web PubSub) to 5M clients | Connection-heavy; fan-out of every update to 5M sockets | Sub-second | High; see [Chapter 1](#sd-networking) |

> **Watch out!** The client's countdown must use **`serverTime` from `state.json`**, not the phone's clock. Phones are routinely seconds off, and people will notice that their friend's countdown hit zero first.

### Deep dive 2: the virtual waiting room and the lottery

There are three ways to decide who goes first:

| Model | How it works | Fair? | Herd at 18:00:00? |
|---|---|---|---|
| **First come, first served** | Whoever's request lands first wins | No: rewards fast networks, bots and people refreshing | **Worst**: everyone clicks at the same millisecond |
| **FIFO queue by join time** | Earlier joiners go first | Somewhat: rewards whoever joins at 17:45:00.000, so the herd just moves to 17:45 | Moves the herd earlier |
| **Randomised lottery among early joiners** | Everyone who joins before 18:00 gets a random place | Yes: joining at 17:46 or 17:59 is the same | **None**: there's no reason to hammer at any instant |

PulseStream uses the **lottery**, implemented without anyone needing to ask "what's my position?":

1. **At join**, the server draws a random score between 0 and 1 from a cryptographic random generator and puts it, signed, inside the queue token. Users who join **after** 18:00 get a score of 1 plus the fraction of the minute, so they queue behind every early joiner, in join order.
2. The server adds the score to a **histogram** in Redis (1,000 bands, sharded into 16 buckets by user hash so no single key is hot).
3. **From 18:00**, the admission controller raises a **threshold** every 250 ms so that about 2,000 people per second have scores below it. It uses the histogram to translate "admit 500 more" into "raise the threshold from 0.0020 to 0.0021".
4. It writes the threshold to `state.json`. Every client compares its own score with the threshold locally.
5. When a client's score is below the threshold, it calls **admit**. The server verifies the signature on the queue token, checks the score really is below the current threshold, and issues a checkout pass.

Here's the lottery from one client's point of view:

```mermaid
sequenceDiagram
  participant C as Kunal's app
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

> **Watch out!** The score must be **secret until it matters** and **signed**. If clients could pick their own score, or read others' scores, the lottery becomes a race to forge tokens. HMAC-signed tokens, verified on every admit call, close that door.

> **Mini-challenge:** the controller wants to admit 2,000 people per second. The histogram shows 5,000 people per band of width 0.001. How much should the threshold rise every 250 ms? (Answer: 500 people per tick ÷ 5,000 per band = 0.1 of a band = 0.0001.)

### Deep dive 3: the inventory gate and the slot claim

Admission brings about 2,000 people a second to the Buy button. Now we must sell exactly 10,000 pairs. There are three classic ways to decrement stock atomically:

**Option A: atomic decrement in Redis (Lua).**

```lua
-- KEYS[1] = drop42:stock:{s03}
local left = tonumber(redis.call('GET', KEYS[1]) or '0')
if left <= 0 then return -1 end
return redis.call('DECR', KEYS[1])
```

Fast (sub-millisecond) and atomic. But Redis replication is **asynchronous**: if the primary fails right after a `DECR`, the replica that takes over may not have it. The counter is then too high, and you could oversell by however many writes were lost.

**Option B: conditional update in Cosmos DB (patch with a filter).**

```csharp
// Shape only. Succeeds only while remaining > 0; otherwise 412 Precondition Failed.
await buckets.PatchItemAsync<StockBucket>(
    id: "drop42-s03", partitionKey: new PartitionKey("drop42-s03"),
    patchOperations: new[] { PatchOperation.Increment("/remaining", -1) },
    requestOptions: new PatchItemRequestOptions { FilterPredicate = "FROM c WHERE c.remaining > 0" });
```

Durable and atomic per document. One document is one hot logical partition, so you must spread stock across many bucket documents in different partitions.

**Option C: conditional update in Azure SQL.**

```sql
UPDATE dbo.Stock SET Remaining = Remaining - 1
WHERE DropId = @dropId AND Bucket = @bucket AND Remaining > 0;
-- @@ROWCOUNT = 1 → you got one; 0 → empty
```

Durable and simple, but every request for the same row **waits for the row lock**: a single hot row handles only a limited number of updates a second.

| Option | Atomic? | Durable on failover? | Throughput on one hot item | Notes |
|---|---|---|---|---|
| A. Redis Lua | Yes | **No** (async replication) | Very high | Perfect as a **gate**, unsafe as the **truth** |
| B. Cosmos DB conditional patch | Yes | Yes | Limited per logical partition: shard into buckets | Great if your stack is Cosmos DB |
| C. SQL `UPDATE … WHERE Remaining > 0` | Yes | Yes | Limited by row lock contention: shard into buckets | Simple, familiar |
| **D. SQL slot rows + `READPAST`** | Yes | Yes | **High**: claimers never wait for each other | PulseStream's choice |

**Option D: claim a free row, skipping rows other claimers have locked.** Instead of 1 counter, there are 10,000 rows. Each claim takes the first free row that **nobody else is touching right now**:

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

1. **The gate (Redis, Option A):** 20 stock shards of 500, each on a different cluster slot. The user's shard is chosen by user hash; if it's empty, the API tries up to three other shards. When the gate says no, the request ends in under a millisecond. When the **total** hits zero, the controller sets `soldOut: true` in `state.json`, and clients stop calling.
2. **The truth (SQL, Option D):** only requests that pass the gate reach SQL, which claims a real row inside a transaction together with the order and an outbox message.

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

> **Aha!** Redis can lie (after a failover it might say "3 left" when there are none), but it can only lie in the **optimistic** direction for a few writes, and SQL catches every lie because there's no row to claim. Redis can also lie pessimistically (say "0 left" when a reservation just expired); the expiry worker fixes that by re-adding stock to the gate. **Redis protects SQL from load. SQL protects customers from overselling.**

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

### Deep dive 4: payment, expiry and the reserve → pay → confirm saga

The checkout is a short **saga** ([Services Chapter 5](#services-resilience)): a sequence of local steps, each with a compensation.

```mermaid
sequenceDiagram
  participant K as Kunal's app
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

| Step | Action | Compensation |
|---|---|---|
| 1 | Claim slot (Reserved), create order (AwaitingPayment) | Release slot (Free), cancel order |
| 2 | Customer pays on the provider's hosted page; reference = reservation ID | Refund (only if paid but not confirmable) |
| 3 | Webhook → Service Bus → worker marks slot Sold, order Paid | None needed: this is the pivot |

**Idempotency everywhere.** The reservation ID is the idempotency key for the payment, the webhook processing and the order update ([Messaging Chapter 2](#messaging-delivery)). The webhook receiver does nothing except verify the signature and enqueue to Service Bus with `MessageId = provider event ID`, so duplicate deliveries from the provider are de-duplicated.

**Expiry.** An expiry worker runs every 5 seconds:

1. Find slots with `Status = 'Reserved' AND ExpiresAt < now`.
2. **Before releasing**, ask the payment provider for the status of that reservation's payment. If the outcome is unknown (the provider timed out), mark the slot `PaymentUnknown` and **don't release it** until the outcome is known.
3. If definitely unpaid, set the slot to Free, cancel the order, and return one unit to the Redis gate.
4. Tell the admission controller: released units let it admit more people from the waiting room (the "second chance").

Put together, one slot row moves through these states:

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

> **Watch out!** The most expensive bug in flash sales is "the payment timed out, so we released the pair, then the payment succeeded". Now you've charged someone for a pair you sold to someone else. A timeout is **not** a failure; it's **unknown**. Hold the slot until you know.

### Deep dive 5: bots, scalpers and fairness

Bots don't need to beat your rate limiter; they need to look like 5,000 people. Defence is about making each fake person **expensive** and **detectable**.

| Layer | Control | Stops |
|---|---|---|
| Pre-registration | Verified phone, payment method on file, account age or purchase history | Fresh throwaway accounts |
| One entry per… | Per user, per payment instrument, per phone number, per device | One person running 50 accounts with one card |
| Edge | Front Door WAF bot protection, managed rule sets, rate limits per IP on `/join` and `/admit`; a JavaScript challenge action where available (check current WAF support) | Scripted HTTP floods, known bad IP ranges |
| The lottery | Join time gives no advantage | Speed bots, the "refresh at 17:59:59.900" crowd |
| Device-bound checkout pass | Pass tied to the device/session that was admitted | Selling or sharing admission links |
| After the Drop | Fraud review of orders (shared addresses, card BINs, device fingerprints); cancel and re-offer to the waitlist | Whatever got through |

> **Aha!** The lottery is your strongest anti-bot control, and it costs nothing at runtime. A bot's main advantage is speed. When speed doesn't matter, bots are just more lottery tickets, and pre-registration makes extra tickets expensive.

### Deep dive 6: the thundering herd at 18:00:00

Even with a lottery, human nature produces a spike: people open the app at 17:59 and leave it open. Here's where each wave of load goes:

| Moment | What clients do | Who serves it |
|---|---|---|
| 17:45 → 17:59 | Load the static page, join | Edge (page); API (joins, about 5,600/s, 33,000/s in the last minute) |
| 17:59 → 18:00 | Read `state.json` every 2 s | Edge only |
| 18:00 → 18:00:10 | About 20,000 admits and claims | API + Redis + SQL (2,000/s) |
| 18:00:10 onward | `soldOut: true` | Edge only |
| 18:00 → 18:10 | Payments and webhooks | Provider + Service Bus + worker (under 200/s) |
| 18:10 → 18:20 | Expiries → second-chance admissions | Small trickle |

Three more herd-breakers:

- **Jittered polling.** Clients read `state.json` every 2 seconds **plus a random 0–500 ms**, so 5 million clients don't synchronise.
- **Pre-scaled compute.** KEDA reacts in seconds; the herd arrives in milliseconds. The Drop pipeline raises Container Apps `minReplicas` 30 minutes before the Drop and lowers it an hour after.
- **Pre-warmed everything.** Redis connections open, SQL connection pools filled, the Drop page purged and re-cached, DNS and TLS sessions warm at the edge.

### Deep dive 7: one global inventory, or one per region?

PulseStream runs in three regions. Where does the inventory live?

| Model | How it works | Pros | Cons |
|---|---|---|---|
| **One global pool** in one region | All claims go to the SQL database in Central India | Simple; exact; no rebalancing | Claims from Europe and the US cross regions (roughly 150–250 ms) |
| **Per-region allocation** | EU 3,000, US 3,000, India 4,000, rebalanced after 5 minutes | Local claims, fast | Unfair: one region sells out while another has stock; rebalancing logic |
| **Multi-region writes** (Cosmos DB, last-writer-wins) | Every region decrements locally | Fast | **Oversells.** Concurrent writes in two regions both "win". Never use LWW for inventory. |

PulseStream chooses **one global pool**. The claim is **one call per admitted shopper**, so an extra 200 ms is invisible next to a payment page. The waiting room, `state.json`, the static page and the rest of the API stay regional. If the primary region fails mid-Drop, the Drop **pauses** (phase `paused` in `state.json`) while SQL fails over to its geo-secondary; pausing a Drop is embarrassing, overselling is worse. ([Chapter 11](#sd-multi-region) covers the trade-off in general.)

Here's what stays regional and what goes to the one pool:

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

> **Watch out!** "Can't we just use Cosmos DB multi-region writes for stock?" is a common interview trap. Last-writer-wins resolves conflicts by **discarding** one write, which for a counter means **losing a decrement**. You need a single writer (or a conflict-free design) for anything that must never go negative.

### Deep dive 8: when Redis fails in the middle of the Drop

Azure Managed Redis runs with a replica (zone-redundant if you choose); a primary failure promotes the replica within seconds. During those seconds, and afterwards, here's what PulseStream's design does:

| Redis role | If unavailable | If it lost recent writes |
|---|---|---|
| Lottery histogram | Controller keeps the **last threshold** and raises it on a timer (slightly less precise admission) | A few joins missing from the histogram: admission is marginally off; harmless |
| Threshold | Clients keep reading `state.json`; the controller also stores the threshold in SQL every second | Rebuilt from SQL |
| Stock gate | API **skips the gate** and goes straight to SQL, protected by an in-process limit of 50 concurrent claims per instance | Gate says "some left" when there are none → SQL says no |
| Checkout passes | Fall back to verifying the signed pass alone (it's self-contained) | A user might get a second pass; the unique index still allows one pair |

After recovery, a resync job sets each stock shard from SQL's count of free slots.

> **Aha!** This is why you design Redis as an **accelerator**, never as the **only** place a fact lives. Every Redis key in this design can be rebuilt from SQL or recomputed. Its failure degrades speed, never correctness.

### Deep dive 9: reconciliation after the Drop

When the dust settles, three systems must agree: SQL slots, SQL orders, and the payment provider's settlement report.

1. Every **Sold** slot has a **Paid** order and a **captured** payment.
2. Every captured payment matches exactly one Sold slot. Any extra captured payment (paid twice, or paid after release) → automatic refund and an apology email.
3. Every **PaymentUnknown** slot is resolved within 24 hours by querying the provider.
4. The count of Sold slots ≤ 10,000. (By construction it always is; checking it anyway is cheap.)

A nightly reconciliation job does this for every Drop, and the results go on the Drop dashboard. **If reconciliation ever finds an oversell, it's a Sev 1**, because the design says it's impossible.

## Step 7 · Bottlenecks, failure modes and scaling to 10×

| Failure | What happens | Mitigation |
|---|---|---|
| Edge config mistake: `state.json` not cached | 1 million requests/s hit the origin | Load-test the **edge path**, not just the origin; alert on origin requests to `state.json` |
| SQL primary failover mid-Drop | Claims fail for tens of seconds | Phase `paused`; clients wait; resume when healthy |
| Payment provider slows | Payments take minutes; reservations near expiry | Extend expiry automatically when the provider is degraded; never release on timeout |
| Webhook storm or duplicates | Many deliveries of the same event | Signature check, Service Bus duplicate detection, idempotent worker |
| Bot wave on `/join` | Joins spike, many from one ASN | WAF rate rules, challenge, per-device and per-instrument limits |
| Clock differences | Users see different countdowns | `serverTime` in `state.json`; admission controlled only by the server threshold |
| Hot Redis shard | One shard's CPU pegged | 16 histogram buckets, 20 stock shards, hash tags spreading them across nodes |

**At 10× (50 million joiners, 100,000 pairs):**

- The edge-cached `state.json` still costs the origin about 100 requests a second: **the design doesn't care** how many people wait.
- Joins rise to about 330,000 a second in the last minute: spread the join API across all regions, and open the join window earlier (30 minutes) to flatten it.
- 100,000 slot rows with `READPAST` claims at 20,000 a second: split slots across several databases by **slot range** (each database owns a range; the gate routes claims), or move the slot table to Hyperscale. Test it.
- Payments rise to 1,000–2,000 a second: this is now the provider's problem as much as ours; negotiate capacity, or spread the Drop over several release waves.

## The Azure blueprint

| Need | Azure service | Configuration that matters |
|---|---|---|
| Edge, static page, state cache, bot defence | **Azure Front Door Premium + WAF** | Long cache for static assets; `max-age=2` for `state.json`; rate-limit rules on `/join` and `/admit`; bot protection rule set |
| Static assets | **Blob Storage** (static website) as a Front Door origin | Versioned file names, so a new release never mixes cached files |
| Drop API, controller, workers | **Azure Container Apps** | `minReplicas` raised by the pipeline before the Drop; KEDA on Service Bus for the order worker |
| Waiting room, gate, passes | **Azure Managed Redis** | Clustered, zone-redundant; hash tags to spread shards |
| Inventory and orders | **Azure SQL Database** (Business Critical or Hyperscale) | Zone-redundant; geo-replica / failover group; `READPAST` claims |
| Payment events | **Azure Service Bus Premium** | Duplicate detection; DLQ alert > 0 |
| Customer sign-in | **Microsoft Entra External ID** (check current product status) or your existing identity provider | Pre-registration requires verified phone |
| Load and chaos | **Azure Load Testing**, **Azure Chaos Studio** | Rehearse herd, Redis failover, SQL failover, provider slowdown |
| Observability | **Application Insights**, **Azure Monitor**, workbooks | Origin RPS, gate rejects, claims/s, reservations, payments, expiries, oversell check |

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

The pipeline step that pre-scales before the Drop:

```bash
# Shape only: run from the Drop runbook pipeline at T-30 min, reversed at T+60 min.
az containerapp update -n drop-api -g rg-drops \
  --min-replicas 120 --max-replicas 400

az containerapp update -n drop-order-worker -g rg-drops \
  --min-replicas 20 --max-replicas 60
```

A Front Door rule that caches `state.json` for exactly 2 seconds is a rule set with a **route configuration override**: cache behaviour "override always", duration `00:00:02`, matched on the path `/drops/*/state.json`. (Check the current rules engine action names in the docs; the idea is what matters: a short, forced cache on one tiny shared file.)

### Production guardrails

- [ ] Inventory truth lives in SQL slot rows; nothing else can sell a pair.
- [ ] One pair per user enforced by a **unique index**, not application logic.
- [ ] Every Redis key can be rebuilt from SQL; resync job tested.
- [ ] `state.json` is edge-cached; a synthetic check confirms the cache hit ratio before the Drop.
- [ ] Payment timeouts become `PaymentUnknown`, never "release".
- [ ] Reservation, payment and webhook steps are idempotent, keyed by reservation ID.
- [ ] `minReplicas` raised before the Drop; connection pools warm.
- [ ] A **kill switch**: phase `paused` in `state.json` stops all admissions instantly.
- [ ] Reconciliation runs after every Drop; any oversell pages Nikhil's on-call.

## The Drop day runbook

| Time (IST) | Who | Action |
|---|---|---|
| T-7 days | Nikhil, you | Full rehearsal with Azure Load Testing: 50,000 joins/s, 5,000 claims/s, edge `state.json` at 1M requests/s from many locations; Chaos Studio: Redis failover and SQL failover during the test |
| T-3 days | Tanvi | Create 10,000 slot rows; verify counts; dry-run reconciliation on a test Drop |
| T-1 day | Gauri | Front Door: Drop page published and cached; `state.json` rule verified; WAF rules in prevention mode |
| T-1 h | Ishaan's team | Pre-registration closes; final audience number shared with SRE |
| T-60 min | Everyone | Deploy freeze for all PulseStream services; war room open; dashboards on the wall |
| T-30 min | Pipeline | Pre-scale Container Apps; raise SQL and Redis capacity if needed; warm pools; seed Redis gate from SQL |
| T-15 min (17:45) | Controller | Phase `joining`: Join button live |
| T-1 min | War room | Check: join rate, edge hit ratio for `state.json`, error rate, Redis CPU |
| 18:00:00 | Controller | Phase `admitting`: threshold starts rising |
| 18:00:10 (about) | Controller | Gate total hits zero → `soldOut: true` |
| 18:00 → 18:10 | Sid | Watch payments, webhooks, DLQ depth (must be 0), PaymentUnknown count |
| 18:10 → 18:20 | Controller | Expiries release pairs; second-chance admissions from the waiting room |
| 18:30 | Tanvi | First reconciliation pass: Sold slots vs paid orders vs provider |
| T+60 min | Pipeline | Scale back down; lift deploy freeze |
| T+1 day | You | Blameless review: what was close to breaking, and what we'll change next Drop |

> **Production war story:** in an earlier PulseStream test Drop (illustrative), the load test passed brilliantly, because it hit the **origin** directly. On the day, a typo in the Front Door rule meant `state.json` was served with `no-store`. Every client's 2-second poll went straight to the origin: about 2 million requests a second. The API autoscaled to its maximum and still fell over. The lesson stuck: **load-test through the same edge, with the same rules, that customers use.**

## Trade-offs we chose

| Decision | We chose | We gave up | Why |
|---|---|---|---|
| Ordering | Randomised lottery among early joiners | "First come, first served" thrill | Fairness, and it removes the herd and the bots' speed advantage |
| Status updates | Edge-cached shared state, 2 s stale | Real-time push | Origin load independent of audience size |
| Inventory truth | SQL slot rows with `READPAST` | Pure in-memory speed | Oversell impossible by construction |
| Fast path | Redis gate in front of SQL | Simplicity of one store | 99%+ of requests rejected in under 1 ms |
| Geography | One global inventory pool | Local claim latency | Exactness, no rebalancing |
| Failure mode | Pause the Drop on primary failure | Continuous availability during failover | Correctness beats uptime for scarce goods |
| Payment timeouts | Hold as unknown | Faster re-release of pairs | Never charge for a pair someone else got |

## Interviewer follow-ups

**1. "Why not just put the orders on a queue and process them one by one? A queue guarantees no oversell."**
A single consumer processing a queue in order can't oversell, true. But it turns the herd into a **backlog**: 5 million requests in a queue means most people wait minutes to learn they lost, and the queue still has to accept millions of writes in seconds. Queues are great **after** the reservation (payment events, emails), but the **decision** "did you get one?" should be instant. Shed the losers early instead of queueing them.

The two shapes side by side:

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

**2. "Redis says 5 left, SQL says 0. What does the user see, and how do you fix the drift?"**
The user passes the gate, the SQL claim finds no free row, and they get "sold out", correctly. The API returns the unit to the gate (or the resync job sets the shard to SQL's free-slot count). The drift costs one wasted SQL round trip per user while it lasts, and it's bounded by the number of lost Redis writes.

**3. "A user's payment succeeds 11 minutes after the reservation, after it expired. What happens?"**
With the design above, it can't be released while the payment status is unknown, so the expiry worker would have asked the provider first. If the provider genuinely reports the payment as completed after release (a provider bug), reconciliation catches a captured payment with no Sold slot and **refunds automatically**. If there's still a free slot (someone else's reservation expired), policy could offer it to this user instead of refunding.

**4. "How do you stop one person running 200 accounts?"**
Make each account expensive: verified phone, payment instrument on file, account age or purchase history. Enforce one entry per phone and per payment instrument (hashed). Device fingerprinting at join. After the Drop, cluster orders by shipping address, card BIN and device, cancel the cluster and re-offer to the waitlist. No single control is perfect; together they make farming unprofitable.

**5. "The Drop is global. Isn't the lottery unfair to people in time zones where 18:00 IST is 4 a.m.?"**
That's a product decision, not an engineering one, but engineering can offer options: regional Drops at local evening times with separate allocations, or a longer join window (for example, 24 hours of pre-registration with the lottery at the Drop time) so nobody needs to be awake at the exact moment. Because the lottery doesn't reward speed, people can join and go back to sleep.

**6. "What's the single most important load test?"**
The **edge path under a synthetic herd**: millions of `state.json` reads per second from many locations through Front Door with production rules, plus the join burst in the last minute. The origin-only tests are necessary but not sufficient; the edge is what saves you.

**7. "How would this change if each user could buy up to three pairs?"**
Claim up to three rows in one statement (`TOP (@qty)`) inside the same transaction, and change the uniqueness rule from "one row per user" to "at most three rows per user" (enforced with a per-user counter row updated in the same transaction, or a check before claiming inside a serializable section for that user). The gate takes `@qty` units. Expiry and refunds work per row.

**8. "Could you do this without Redis at all?"**
Yes, at PulseStream's size. Admission control and the edge cache already cut claims to about 2,000 a second, which SQL slot claims handle. Redis earns its place by making the 99% of "no" answers cost under a millisecond and by protecting SQL from mistakes in admission control. If you remove it, keep the in-process concurrency limit in front of SQL and lean harder on `soldOut` in `state.json`.

## Key takeaways

- A flash sale is a **ratio problem**: hundreds of losers per winner, all at once. Make losing cheap.
- **Static page + edge-cached shared state** makes origin load independent of audience size.
- A **randomised lottery** among early joiners is fairer, kills the 18:00:00 herd, and neutralises speed bots.
- **Redis is a gate, not the truth.** The truth is a finite set of slot rows, claimed with `UPDLOCK, READPAST`, so overselling is impossible by construction.
- A payment **timeout is unknown, not failed**: never release a reservation on a timeout.
- **Rehearse through the edge**, with chaos, and keep a kill switch that pauses the Drop.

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
