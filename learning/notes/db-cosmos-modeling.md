---
title: Chapter 8 · Advanced Cosmos DB modelling and consistency levels
track: Databases in Depth
date: 2026-12-02
summary: How ShopScale replaced cross-container order-history joins with change-feed materialised views, why an index-everything policy doubled its write RUs, how to choose between embedding and referencing and model several item types in one container, how the latest-version and all-versions-and-deletes change feed modes differ, and how the five consistency levels, session tokens and multi-region writes decide whether a shopper in a second region sees their own cart.
---

## In short

[Chapter 7](#db-cosmos-partitioning) decided **where** items live. This chapter decides **what shape** they take, **how** they stay in sync, and **what a reader is allowed to see**.

Four ideas carry it:

1. **Model for access patterns, not entities.** List the requests first. Then shape items so the hottest requests are a point read or one single-partition query. **Embed** what's read together, bounded and owned. **Reference** what's unbounded, shared or changes on its own schedule. Put several item types in one container with a **`type` discriminator** when they share a partition key and are read together.
2. **Use the change feed to build read models.** Every write to a container appears in its change feed, in order per partition key value. A small processor turns that stream into **materialised views**: the same data reshaped and re-keyed for another access pattern. The default **latest version** mode gives you the current state of changed items. The **all versions and deletes** mode (GA 2026-06-02) gives you every create, replace and delete with the previous image, but it needs **continuous backup** and only keeps changes within the backup window.
3. **Indexing is a write tax you choose.** By default Cosmos DB indexes every path of every item. That's convenient and expensive. Exclude what you never filter or sort on, and add **composite indexes** for the `ORDER BY` and filter-plus-sort queries you do run.
4. **Consistency is a dial, not a switch.** Cosmos DB has five levels: **Strong, Bounded staleness, Session (the default), Consistent prefix and Eventual**. Stronger levels cost more read RUs and more latency, and constrain multi-region setups. **Session** gives each client read-your-writes, but only if the **session token** travels with the user between services and regions.

By the end of this chapter, ShopScale's "My orders" page goes from about 600 RUs and 2.4 seconds to under 10 RUs and tens of milliseconds, catalogue writes cost half what they did, and the cross-region "where did my cart item go?" bug is fixed without paying for Strong consistency.

> 🔗 **Deep dive:** the theory of consistency models, CAP and PACELC is in the System Design track's [The consistency spectrum](#sd-consistency/h-the-consistency-spectrum), [PACELC: the trade-off you pay every single day](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day) and [Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels). The pattern view of read models is [Pattern: Materialized View](#dp-cqrs-event-sourcing/h-pattern-materialized-view). This chapter goes into what Cosmos DB actually does, what it costs, and how to ship it.

## The production database crisis

### Month 7, Monday 09:15: "My orders" is the slowest page in the app

At 09:15 Jyoti opens the mobile team's weekly report expecting a pat on the back. Instead the first chart is a red bar, twice as long as anything else on the page, labelled "My orders". Below it, a support agent has pasted a shopper's message: "I paid an hour ago. Your app says I have no orders. Should I pay again?"

The partition redesign from Chapter 7 shipped. The flash-sale 429s are gone, and the cart page costs about 15 RUs instead of 400. **Narendra Bhide**'s forecast came down. Everyone relaxed for exactly three weeks.

Then the mobile team's weekly performance report lands. The slowest screen in the app is now **"My orders"**: p95 latency of **2.4 seconds**, and about **600 RUs per view** (illustrative, measured from diagnostic logs).

"My orders" was never part of the redesign. Orders are written to **Azure SQL Database** (`dbo.Orders` and `dbo.OrderLines`) by **Vasant Purohit**'s checkout service, and that's still the source of truth. But a year ago, to keep read traffic off the checkout database, a nightly job began copying orders into four Cosmos DB containers that mirrored the SQL tables:

| Mirror container | Partition key | What it holds |
|---|---|---|
| `ordersMirror` | `/merchantId` | Order header |
| `orderLinesMirror` | `/merchantId` | One item per order line |
| `shipmentsMirror` | `/carrierId` | Shipment and tracking events |
| `paymentsMirror` | `/merchantId` | Payment status per order |

The app's "My orders" screen does what Jyoti's old cart page did: it queries `ordersMirror` by `userId` (fan-out, because the key is `merchantId`), then for each order fetches lines, shipments and payments from three more containers. A shopper with 30 orders triggers more than 90 requests. And because the copy is nightly, an order placed at 10:00 doesn't appear in "My orders" until tomorrow. That generates **support tickets**: "I paid but my order isn't showing."

The merchant dashboard is worse. Merchant **40017** opens "today's orders", and the dashboard runs a cross-partition query with an `ORDER BY` across `ordersMirror`, which times out on busy days.

### Tuesday 14:00: the write bill creeps back

**Narendra** sends a short email to you and **Jyoti Mahajan**: "Cosmos DB spend is up 30% month on month again. What changed?"

Jyoti finds it in an hour. The new `catalog` container, partitioned on `/productId`, was created with the **default indexing policy**, which indexes every path of every item. Product items are big: a free-form `attributes` bag with up to 80 properties per product (driver size, impedance, fabric, wattage), a long marketing `description`, and an embedded `variants` array. The nightly re-pricing job patches prices on about two million products. Each patch rewrites the item and **updates every index entry** for it.

Jyoti measures a single price patch with `RequestCharge`:

| Item | Indexing policy | RUs per price patch, illustrative |
|---|---|---|
| Typical headphone product, 6 KB | Default, all paths | about 28 |
| Same item | Opt-in, 9 queried paths | about 13 |

The default policy **more than doubles** the write cost, for paths nobody ever filters on.

```mermaid
pie showData
  title Where a catalogue write's RUs went, default policy, illustrative
  "Base write and replication" : 44
  "Indexing the attributes bag" : 30
  "Indexing description and marketing text" : 13
  "Indexing the variants array" : 13
```

### Thursday 11:30: the cart item that vanished

ShopScale has just added a second Azure region, **Southeast Asia**, next to its primary **Central India**, to serve growing traffic in Singapore and Malaysia with lower latency. The Cosmos DB account now replicates to both regions. Writes still go to Central India; reads are served from the nearest region. Azure Front Door sends each shopper to the nearest app deployment.

On Thursday, the support team escalates a cluster of complaints from Singapore: "I added headphones to my cart, and when I opened the cart they weren't there. I refreshed and they appeared."

**Rukmini Oak** reproduces it in ten minutes. The add-to-cart request lands on app pod A in Southeast Asia, which writes the cart to Central India. The shopper's next request, "show my cart", lands on **pod B**, a different process with a different `CosmosClient`. Pod B reads from the **local Southeast Asia replica**, which is a few hundred milliseconds behind. The cart it reads doesn't have the headphones yet.

### Thursday 15:00: the consistency debate

The review gets heated.

**Vasant Purohit**, the checkout backend lead, has had a rough few months: his search query was the one that parameter-sniffed in month 2. He wants certainty. "Set the account to **Strong**. Then every read sees every write, everywhere. Done."

**Jyoti** has read the docs. "Strong in two regions means every write waits for both regions to commit. That's the cross-region round trip on every add-to-cart. And reads cost about double the RUs. Narendra will have something to say about that."

**Rukmini** worries about failure. "If the link between regions has a bad day, what happens to writes under Strong?"

**Prakash Bhandari**, the CTO, cuts in. "Checkout under 300 ms. Shoppers see their own cart. And I don't want to double the bill we just halved. You've got a day."

They all look at you.

```mermaid
timeline
  title Month 7, three problems in one week
  Monday : My orders p95 at 2.4 seconds and about 600 RUs per view
         : Orders arrive in Cosmos DB only after the nightly copy
  Tuesday : Spend up 30 percent month on month
          : Default indexing doubles catalogue write RUs
  Thursday : Singapore shoppers lose cart items for a refresh
           : Team argues Strong against Session consistency
  Friday : Decision record for orders-view, indexing and consistency
```

### What the review found

1. **Order history was modelled as a mirror of the write model.** Four containers copied the SQL tables one-to-one, so the read side inherited the write side's joins without the join engine.
2. **The read model was stale by design.** A nightly copy meant "I just ordered" wasn't visible for up to a day.
3. **Nothing was keyed for the reader.** Shoppers ask by user, merchants ask by merchant and day. The mirrors were keyed by merchant and carrier.
4. **Indexing was left at the default** on a write-heavy container with large, irregular items.
5. **Session consistency was on, but the session wasn't.** The session token lived inside one `CosmosClient` in one pod. Shopper requests hopped between pods and regions without it.
6. **Nobody had written down which data needs which guarantee.** "Make it Strong" was a reaction to not having that list.

> **Mini-challenge:** before reading on, take a side in Thursday's debate. The shopper needs to see their own cart change. Which is the smallest guarantee that delivers that, and what would it take for Strong to be the right answer instead?
>
> <details><summary>Answer</summary>
>
> Read-your-writes for one shopper, which is exactly Session consistency, if the session token reaches whichever pod serves the next request. Strong would be the right answer only if *other* people's reads had to see a write instantly everywhere, such as a stock count that two regions both sell from. ShopScale keeps that kind of data in Azure SQL, not Cosmos DB.
>
> </details>

The rest of the chapter builds the mechanics, then the fixes: a single `orders-view` container fed by events, a tuned indexing policy, and session tokens that travel with the shopper.

```mermaid
erDiagram
  ordersMirror ||--o{ orderLinesMirror : "joined in app code"
  ordersMirror ||--o| paymentsMirror : "joined in app code"
  ordersMirror ||--o{ shipmentsMirror : "joined in app code"
  ordersMirror {
    string id
    string merchantId "partition key"
    string userId
    datetime placedAt
    string status
  }
  orderLinesMirror {
    string id
    string merchantId "partition key"
    string orderId
    string variantId
    int qty
  }
  paymentsMirror {
    string id
    string merchantId "partition key"
    string orderId
    string state
  }
  shipmentsMirror {
    string id
    string carrierId "partition key"
    string orderId
    string trackingState
  }
```

*The month-7 order mirrors: four relational tables wearing JSON. "My orders" asks by `userId`, which none of them is keyed on.*

## Storage engine and core mechanics

### Modelling starts with a list of requests

**In plain English:** before you design a single item, write down every question the application will ask, how often, and how fast it must answer. Then shape the data so the frequent questions are the cheap ones.

In a relational database you model the **entities** and their relationships, normalise, and trust the optimiser to answer any question later with joins and indexes. In Cosmos DB there are no joins across items, and every request is priced. So you model the **questions first**.

The analogy is a restaurant kitchen. A relational kitchen keeps every ingredient in its own labelled bin and assembles each dish to order: flexible, but every plate takes many trips. A NoSQL kitchen looks at the menu first and preps **mise en place** for the dishes people actually order. Popular plates come out in one trip. A dish that's not on the menu is slow or impossible, so you'd better know the menu.

Where the analogy breaks: a restaurant changes its menu a few times a year. Product teams add questions every sprint, so the access-pattern table is a living document, reviewed whenever a new screen or report is planned.

Here's ShopScale's access-pattern list for the three containers, ranked by frequency at peak. Every design choice below is justified by a line in this table.

| # | Request | Frequency at peak, illustrative | Must be |
|---|---|---|---|
| 1 | Product page: product, variants, price, stock band, review summary | Very high | One point read |
| 2 | Cart page: cart with lines, plus product details for lines | Very high | Point read plus one `ReadMany` |
| 3 | Add to cart, change quantity | High | One write, one partition |
| 4 | Session lookup for every request | Very high | One point read |
| 5 | "My orders": a shopper's recent orders, newest first, with status | High | One single-partition query |
| 6 | Order detail: one order with lines, payment and shipment | Medium | One point read |
| 7 | Merchant dashboard: one merchant's orders today, by status, newest first | Medium | One single-partition query |
| 8 | Product reviews, newest first, paged | Medium | One single-partition query |
| 9 | Re-price products | Batch, nightly | Low-priority writes, cheap per item |
| 10 | Search index and promotions cache stay current | Continuous | Change feed |

> **Boundary check:** the table only protects the questions on it. A new "orders containing product X" report, added without updating the table, will run as a fan-out on a container that was never shaped for it. That's a design review item, not a query-tuning one.

**Edge cases and exceptions:**

- **Rare but heavy questions.** A monthly merchant statement can be rarer than every row in the table and still cost more than all of them together. Rank by frequency **times** cost, and send heavy analytics to an analytical copy.
- **Questions that need two keys.** "My orders" (by shopper) and the dashboard (by merchant) can't both be single-partition queries on one item shape. That's the signal for a second view, built below.

### Embedding vs referencing

The first modelling decision for any relationship is whether the child data lives **inside** the parent item (embedding) or in **its own items** that point to the parent (referencing).

**The everyday analogy:** a passport and its visa stamps. The stamps live inside the passport because you always show them together, and a passport only has so many pages. Your travel history across a lifetime doesn't fit inside it, so the border agency keeps that in its own records and links them to your passport number. Where the analogy breaks: a passport is rarely updated by two people at once. A popular cart item with embedded lines can be, which makes the whole item the unit of contention.

Embed when:

- the child data is **read together with the parent** almost every time (cart lines with the cart);
- the child set is **bounded** and small (a cart has tens of lines, not thousands);
- the child data is **owned** by the parent and doesn't have a life of its own;
- the child data **changes together** with the parent, or rarely.

Reference when:

- the child set is **unbounded** or can grow large (reviews of a popular product, events of a long-lived device);
- the child data is **shared** by many parents (a product referenced by millions of carts);
- the child data **changes independently and often** (stock levels changing every second);
- the child data is read **on its own**, or paged.

There's a middle path that's used most in practice: **reference, but copy the few fields you display**. A cart line stores `productId` (the reference) plus `name` and `unitPrice` at the time of adding (the copy). The cart page can render from the cart alone; only fresh stock and current price need a lookup. Some call this the extended reference pattern. The cost is that copies go stale, which is why the change feed exists.

```mermaid
flowchart TD
  Q1{"Read together with<br/>the parent most times?"}
  Q1 -->|"no"| REF["Reference:<br/>separate items"]
  Q1 -->|"yes"| Q2{"Bounded and small,<br/>tens not thousands?"}
  Q2 -->|"no"| REF2["Reference in the same<br/>logical partition, paged"]
  Q2 -->|"yes"| Q3{"Shared by many parents,<br/>or changes on its own?"}
  Q3 -->|"no"| EMB["Embed in the parent item"]
  Q3 -->|"yes"| COPY["Reference plus copy<br/>display fields,<br/>refresh via change feed"]
```

*The embed-or-reference decision. "Reference in the same logical partition" keeps the related items one single-partition query away.*

Applied to ShopScale:

| Relationship | Decision | Why |
|---|---|---|
| Cart → lines | **Embed** | Always read together, bounded (cap at 100 lines), owned by the cart |
| Cart line → product | **Reference plus copy** name and price at add time | Products are shared by millions of carts and change independently |
| Product → variants | **Embed** | Read together on every product page, bounded (tens) |
| Product → reviews | **Reference**, same logical partition (`productId`) | Unbounded for popular products, paged, but always asked for per product |
| Product → review summary | **Embed** (average and count) | Shown on every product page; updated by the change feed from review items |
| Product → stock | **Embed a stock band** ("in stock", "low", "out") | Exact stock is owned by Azure SQL `dbo.Inventory`; the page needs only the band |
| Order → lines, payment, shipment status | **Embed** in the order view item | Read together on "My orders" and order detail, bounded per order |

#### Worked example: what the 100-line cap protects

Jyoti measured carts with illustrative line sizes of about 250 bytes each:

| Cart | Item size | RUs per add-to-cart, illustrative | Notes |
|---|---|---|---|
| 3 lines (the median) | about 1.5 KB | about 7 | The common case |
| 40 lines (a busy gift shopper) | about 11 KB | about 18 | Still fine |
| 100 lines (the cap) | about 26 KB | about 35 | Rare; the cap keeps it bounded |
| No cap: a reseller's bot cart, 4,000 lines | about 1 MB | hundreds | Every add rewrites the whole megabyte |

Each add rewrites and re-indexes the **whole** item, so cost grows with the cart, not with the change. The cap turns an open-ended cost into a known worst case, and the bot gets a polite "cart full" instead of a slow, expensive cart.

> **Watch out!** "Embed" has a ceiling. Every item has a maximum size (check the current docs for today's limit), and every write rewrites the whole item and re-indexes its paths. An array that grows forever, such as "all events for this device" or "all reviews for this product", will eventually make every write slow and expensive, then fail. If you can't put a number on the maximum array length, don't embed it.

> **Boundary check:** embedding makes reads cheap and writes coarse. Two writers changing different lines of the same cart still conflict on one item's ETag, so embedding suits data with one writer at a time (one shopper, one order). For data many writers change at once, reference.

**Edge cases and exceptions:**

- **Copied fields go stale on purpose.** A cart line's `unitPrice` is the price when it was added. Checkout must re-price from `catalog` and show any change before payment; the copy is for display, never for charging.
- **Deletes of the referenced item.** If product p-hp900 is withdrawn, carts still hold its copy. Decide whether the change feed removes those lines or marks them unavailable, and test it.
- **Moving from embed to reference later** is a data migration for every existing item. Version the item shape (`schemaVersion`) from day one so readers can handle both during the move.

> **Mini-challenge:** shipment tracking events (label printed, collected, in transit, out for delivery, delivered, plus any delays) need a home in `orders-view`. Embed them all in the `userOrder` item, or not?
>
> <details><summary>Answer</summary>
>
> Embed the **latest** status and timestamp, which "My orders" shows, and reference the full event list as separate items under the same `pk`, paged on the order detail page. Tracking events are written by the carrier on its own schedule and can grow long for a delayed parcel, so they fail the "bounded" and "changes with the parent" tests.
>
> </details>

### Single-container polymorphic modelling

In Chapter 7, twelve containers became three. That only works because one container can hold **several kinds of item**. Cosmos DB doesn't care that two items have different shapes; it indexes whatever JSON arrives. You tell the kinds apart with a **`type` discriminator** property, and you give items that are read together the **same partition key value**.

Think of a shopper's folder in a filing cabinet. The folder (the logical partition) holds a cart form, a session slip and a saved-items list. They're different forms, but they're about the same person, so they sit in the same folder and you pull them out together.

Where the analogy breaks: a paper folder doesn't care how many forms it holds. A logical partition has the same 20 GB and 10,000 RU/s ceiling whatever mix of types you put in it, so every type you add shares that budget.

The `carts` container after the redesign:

```mermaid
classDiagram
  class CartsItem {
    +string id
    +string type
    +string tenantId
    +string userId
    +int ttl
  }
  class Cart {
    +string id = cart
    +string status
    +CartLine[] lines
    +int lineCount
    +datetime updatedAt
  }
  class Session {
    +string id = session
    +string deviceId
    +string locale
    +string currency
    +datetime lastSeen
  }
  class SavedItem {
    +string id = saved-productId
    +string productId
    +string name
    +datetime savedAt
  }
  class CartLine {
    +string productId
    +string variantId
    +string name
    +decimal unitPrice
    +int qty
  }
  CartsItem <|-- Cart
  CartsItem <|-- Session
  CartsItem <|-- SavedItem
  Cart *-- CartLine
```

*Three item types, one logical partition per storefront and shopper. Request 4 (session) and request 2 (cart) are both point reads with fixed `id` values; "everything for this shopper" is one single-partition query.*

The benefits of polymorphic containers:

- **Related items share a partition**, so a single-partition query returns all of them, and a `TransactionalBatch` can update them **atomically** (for example, moving an item from saved-for-later into the cart).
- **Fewer containers means pooled throughput.** Session lookups and cart writes peak at the same time, and they share one autoscale budget instead of each holding its own peak.
- **One change feed** carries every change for the shopper, in order.

The costs:

- **Indexing policy is per container**, so it must cover the union of the types' query needs. Choose included paths carefully.
- **TTL is per item**, which suits this case well: sessions expire in a day, carts in 30 days, saved items never.
- **Queries must always filter by `type`** unless they truly want every kind. Code review should treat a missing `type` filter like a missing `WHERE` clause.
- **Deserialisation needs care.** Read the `type` first, then deserialise into the right class. The scripts section shows a small pattern for this.

> **Aha!** Single-container design is the NoSQL version of "store together what's read together". It isn't about saving money on containers. It's about making the hottest request touch one logical partition.

#### Worked example: the shopper's partition, read and changed

For shopper u-81233 in the main marketplace, the `carts` partition holds a cart (3 lines), a session and 4 saved items (illustrative charges):

| Request | How | RUs, illustrative |
|---|---|---|
| Every page: session | Point read, `id = "session"` | about 1 |
| Cart page | Point read, `id = "cart"` | about 2 |
| Sign-in: everything for this shopper | One query with `type IN (...)`, one partition | about 4 |
| Move a saved item into the cart | `TransactionalBatch`: replace cart, delete saved item | about 12 |

Before the redesign, the same four requests touched four containers and the move was two separate writes that could half-succeed, leaving the headphones both saved and in the cart.

> **Boundary check:** one container only pays off when the types share a partition key **and** are read or changed together. Putting unrelated types in one container just to have fewer containers gives you a muddled indexing policy and one throughput budget for workloads that peak at different times.

**Edge cases and exceptions:**

- **A new type ships before old readers know it.** Old code that deserialises every item as a `Cart` crashes on the first `wishlistShare` item. Ignore unknown types (script 2's `default` branch) and roll readers out before writers.
- **A query that forgets `type`** returns sessions to the cart parser. Make the `type` filter part of a shared query helper, not something each developer remembers.

> **Interview tip:** if an interviewer asks "how many containers should a Cosmos DB app have?", the answer isn't a number. It's "one per family of items that share a partition key, a throughput profile and an indexing profile". ShopScale's three containers differ on all three.

### The change feed: a container's own event log

**In plain English:** every time an item is written, Cosmos DB records it in a stream that other programs can read later, each at its own pace, to keep their own copies up to date.

Every Cosmos DB container keeps a **change feed**: a persistent, ordered record of changes to its items. You don't turn it on; it's there. Readers consume it at their own pace and keep their own position, so many independent consumers can read the same feed without interfering.

The analogy is the journal tape on an old shop till. Every sale is printed in order as it happens. The shop assistant serves customers; the accountant reads the tape later at their own speed, and so does the stock clerk. Neither slows the till down, and each keeps their own bookmark in the tape.

Where the analogy breaks: a till tape prints every sale. The default change feed mode is more like a photograph taken each time the accountant looks: an item that changed three times in between may appear only in its latest state, and a voided sale (a delete) doesn't appear at all.

The guarantees that matter:

- **Ordered per partition key value.** Changes to items with the same partition key value appear in the order they were made. There's **no global order** across partition key values.
- **At-least-once delivery** with the change feed processor. If a consumer crashes after processing a batch but before saving its position, it sees that batch again. **Every handler must be idempotent.**
- **Reading costs RUs.** The change feed is read from the container's throughput, like any other read. A heavy consumer competes with shoppers; mark it low priority where you can.
- **It records changes to items, not intentions.** It shows that an order item now has `status: "shipped"`, not *why*. If you need business events, publish them deliberately (the outbox, below).

#### Two modes

| | **Latest version** (default) | **All versions and deletes** |
|---|---|---|
| What you get | The current version of each changed item | Every create, replace and delete, with metadata and (where available) the previous image |
| Intermediate updates | May be collapsed: if an item changes three times between reads, you may see only the last version | Every version is delivered |
| Deletes | **Not captured**. Use a soft-delete flag plus TTL as a workaround | Captured as delete operations, including TTL expiries |
| Start point | From the beginning, from a point in time, or from now | From now, or from a saved continuation; history is limited to the backup window |
| Retention | As long as the item exists | Only within the **continuous backup** retention window |
| Requirements | None | **Continuous backup** on the account; .NET SDK **3.60.0 or later** for the pull model |
| Status | GA | GA for NoSQL since 2026-06-02 |

```mermaid
stateDiagram-v2
  [*] --> V1: create product p-hp900 at 129 dollars
  V1 --> V2: replace, price 119
  V2 --> V3: replace, price 99 for the flash sale
  V3 --> Deleted: delete, product withdrawn
  Deleted --> [*]
  note right of V3
    Latest version mode may deliver only V3
    if V1 to V3 happened between two reads,
    and never shows the delete
  end note
  note right of Deleted
    All versions and deletes mode delivers
    V1, V2, V3 and the delete, each with
    the previous image where available
  end note
```

*The same four changes seen by the two modes. Latest version is a snapshot stream; all versions and deletes is an audit stream.*

When to use which:

- **Latest version** for materialised views, caches and search indexes that only need "what's true now", where you can model deletes as soft deletes. It's cheaper to reason about and has no backup dependency.
- **All versions and deletes** when the intermediate states or the deletes are the point: price history for compliance, syncing hard deletes to a search index, audit trails, and replicating to another store exactly.

ShopScale uses both. The `carts` and `orders-view` feeds use latest version. The `catalog` feed uses all versions and deletes, because ShopScale must keep a record of every price a product was shown at (consumer-protection rules in some markets require it), and because withdrawn products must vanish from the search index immediately rather than linger until a nightly rebuild.

> **Watch out!** All versions and deletes reads only what's within the **continuous backup** window. If a consumer is down for longer than that window, the history it missed is gone from the feed. Alert on consumer lag well inside the window, and keep a way to rebuild the view from the container's current state.

> **Boundary check:** the change feed tells you **that** an item changed, in order per key value. It doesn't tell you why, it doesn't order changes across key values, and in latest version mode it doesn't tell you about deletes. Anything that needs those three must get them from somewhere else.

#### The change feed processor

You can read the change feed yourself (the **pull model**), but most production consumers use the **change feed processor** built into the .NET SDK v3. It handles the hard parts:

- It stores its **position per partition key range** in a separate **lease container**.
- It **distributes leases** among all running instances of the consumer, so adding instances scales out the work, and a crashed instance's leases are picked up by the others.
- It **follows partition splits**: when a physical partition splits, its lease splits too.
- It calls your handler with batches of changes, and checkpoints after your handler returns successfully.

```mermaid
sequenceDiagram
  participant OV as orders-view container
  participant L as leases container
  participant W1 as Projector instance 1
  participant W2 as Projector instance 2
  W1->>L: acquire leases for ranges 1 and 2
  W2->>L: acquire leases for ranges 3 and 4
  loop every poll interval
    W1->>OV: read change feed for range 1 from continuation
    OV-->>W1: batch of changed userOrder items
    W1->>W1: build merchantOrder items, idempotent upsert
    W1->>L: checkpoint new continuation for range 1
  end
  Note over W1,W2: If instance 1 dies, instance 2 takes its leases after they expire
  W2->>L: acquire expired leases for ranges 1 and 2
  W2->>OV: resume from last checkpoint, may see a batch again
```

*The change feed processor shares work through leases and resumes from checkpoints. "May see a batch again" is why handlers must be idempotent.*

**Edge cases and exceptions:**

- **A poison batch stops its range.** If the handler throws on every attempt for one bad item, the processor retries that batch forever and the lease never moves; every later change in that range waits behind it. Catch per-item failures, park the item in a dead-letter store, and let the batch complete.
- **Changing the processor name starts from scratch.** Leases are keyed by the processor name. Rename it and the new processor starts with no checkpoints (from now, or from the beginning, depending on settings). Treat the name like a schema.
- **The lease container is part of the system.** Delete or re-create it and every projector loses its place. Give it its own small throughput and include it in IaC.

> **Mini-challenge:** Rukmini's dashboard shows the merchant projector's estimated lag growing steadily on one lease, while the other leases sit at zero. Instances are healthy and CPU is low. What's your first suspicion?
>
> <details><summary>Answer</summary>
>
> A poison batch on that range: one item makes the handler throw, so the batch is retried for ever and the checkpoint never advances. Other ranges are fine because each lease moves independently. Find the item in the processor's error logs, fix or dead-letter it, and change the handler so one bad item can't block a range again.
>
> </details>

### Materialised views with the change feed

A **materialised view** is a copy of data reshaped and re-keyed for one reader. The source keeps its shape for writing; the view takes the shape of the question. In Cosmos DB, the change feed is the conveyor belt between them.

**The everyday analogy:** an airport departures board. Each airline owns its own schedule and changes it in its own system; the board is a copy, reshaped for one question ("what leaves from here in the next hour?") and updated within seconds of each change. Nobody books a flight on the board. Where the analogy breaks: if the board shows a wrong gate, an announcement fixes it. A wrong view is fixed by rebuilding it from the source, never by hand-editing the copy.

ShopScale's order history needs two views of the same orders:

- **Shoppers** ask "my orders, newest first" (request 5) and "this order" (request 6). Key by shopper.
- **Merchants** ask "my orders today, by status" (request 7). Key by merchant and day.

The source of truth for orders stays in **Azure SQL Database**, because checkout needs relational transactions across `dbo.Orders`, `dbo.OrderLines` and `dbo.Inventory`. So the pipeline has two hops:

1. **SQL to Cosmos DB.** Vasant's checkout service writes the order and an **outbox** row in the same SQL transaction. A relay publishes `OrderPlaced`, `PaymentCaptured`, `OrderShipped` and similar events to a Service Bus topic. A projector consumes them and upserts one **`userOrder`** item per order into `orders-view`. This replaces the nightly copy, so "My orders" lags by seconds, not a day.
2. **Cosmos DB to Cosmos DB.** A second projector reads the **`orders-view` change feed** and upserts a **`merchantOrder`** item, re-keyed by merchant and day, into the same container.

```mermaid
flowchart LR
  subgraph write["Write side"]
    CO["Checkout service"]
    SQL["Azure SQL Database<br/>dbo.Orders plus outbox"]
  end
  RELAY["Outbox relay"]
  SB["Service Bus<br/>topic order-events"]
  P1["Projector 1<br/>events to userOrder"]
  subgraph view["Azure Cosmos DB: orders-view, key /pk"]
    UO["userOrder items<br/>pk u:userId"]
    MO["merchantOrder items<br/>pk m:merchantId:day"]
  end
  CF["Change feed<br/>latest version"]
  P2["Projector 2<br/>userOrder to merchantOrder"]
  CO --> SQL
  SQL --> RELAY
  RELAY --> SB
  SB --> P1
  P1 --> UO
  UO --> CF
  CF --> P2
  P2 --> MO
```

*The `orders-view` pipeline. Azure SQL stays the source of truth; Cosmos DB holds two read-optimised shapes of each order, seconds behind.*

> 🔗 **Deep dive:** the outbox and its relay are taught in full in the Messaging track's [The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write) and [6. Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay). The wider read-model pattern is [CQRS, explained simply](#services-data/h-cqrs-explained-simply) in the Services track.

The rules that keep views correct:

- **Idempotent upserts.** Every projected item carries the source **version** (for orders, a monotonically increasing `version` from SQL's `rowversion` or an event sequence number). The projector only writes if the incoming version is newer, using an ETag-conditional replace or a version check. Replaying a batch does nothing.
- **Out-of-order tolerance.** Service Bus doesn't guarantee order across sessions, and the change feed only orders within a partition key value. The version check handles a late, older event arriving after a newer one.
- **Rebuildable.** A view is disposable. Keep a tested way to rebuild it from the source: replay events, or a bulk backfill from SQL. If a projection bug corrupts the view, you rebuild; you don't hand-patch.
- **Measured lag.** Alert when the projector is more than, say, 30 seconds behind (illustrative). The change feed processor exposes an **estimator** for exactly this.
- **Honest UI.** For the seconds between "order placed" and "order visible in the view", the app shows the order from the checkout response it already has. Don't make the shopper wait on the view for their own order.

The merchant view's key is `m:40017:2026-11-27`: merchant plus day. Is that hot? Do the sum. On merchant 40017's biggest day, about 200,000 orders produce perhaps four projected writes each (placed, paid, shipped, delivered) at around 10 RUs: about 8 million RUs over the day, or roughly 90 RU/s averaged, peaking at a few hundred RU/s in the sale hour. That's far below a logical partition's 10,000 RU/s, and a day's orders for one merchant are far below 20 GB. No bucket needed. If a merchant ever approached those numbers, you'd add an hour or a bucket to the key.

#### Worked example: one order's journey into two views

Order o-7741203 is placed at 19:44:02 UTC on 5 June (illustrative timings):

| Time | Event | `userOrder` (pk `u:u-81233`) | `merchantOrder` (pk `m:40017:2026-06-05`) |
|---|---|---|---|
| 19:44:02.0 | Checkout commits order and outbox row in Azure SQL | | |
| 19:44:02.4 | Relay publishes `OrderPlaced`, version 1 | Created, `placed`, version 1 | |
| 19:44:03.1 | Projector 2 reads the change feed | | Created, `placed`, sourceVersion 1 |
| 19:44:09.8 | `PaymentCaptured`, version 2 | Replaced, `paid`, version 2 | |
| 19:44:10.5 | Projector 2 again | | Replaced, `paid`, sourceVersion 2 |
| 19:44:11.0 | A Service Bus redelivery of `OrderPlaced`, version 1 | Ignored: version 1 is not newer than 2 | |

The shopper saw the order instantly anyway, from the checkout response. The merchant saw it about a second later. The redelivered event did nothing, which is the whole point of carrying versions.

> **Boundary check:** a view is eventually consistent with its source, by design. It must never be the input to a decision that needs the current truth: refunds, stock checks and payment state are read from Azure SQL, and the view only displays them.

**Edge cases and exceptions:**

- **The backfill races the live projector.** A backfill from SQL written at 19:00 can land after a live event from 19:05 and overwrite it with older data. The version check protects you only if the backfill writes through the same version-checked path (the same trap as [the backfill race](#db-schema-migrations/h-the-backfill-race-you-must-design-out)).
- **"Today" depends on whose clock.** `m:40017:2026-06-05` uses the UTC day, but a merchant in India starts the day at 18:30 UTC the night before. Either key by the merchant's local day, stored on the merchant, or query two UTC days and filter.
- **Rebuilding costs RUs.** A full rebuild of `orders-view` writes every order again. Run it at low priority, into a new container if you can, and switch readers when it's caught up.

> **Mini-challenge:** an order is cancelled in Azure SQL. The `userOrder` shows `cancelled`, but the merchant dashboard still lists it as `paid`. Projector 2's lag is zero. What's the most likely bug?
>
> <details><summary>Answer</summary>
>
> Projector 2 builds `merchantOrder` from the `userOrder` change, so a zero-lag feed means it saw the change and wrote something stale or nothing. The usual culprit is the type filter or a status mapping that doesn't know `cancelled`, or a `sourceVersion` comparison that rejects the update because the versions were compared as strings ("10" sorts before "9"). Check the handler's mapping and comparison, then replay that order.
>
> </details>

### Indexing: how it works and what it costs

**In plain English:** by default Cosmos DB indexes every property of every item, so any filter works. You pay for that on every write. Telling it to index only what you query makes writes cheaper without slowing the reads you care about.

Cosmos DB is **schema-agnostic**: you never declare columns, yet every property is queryable by default. It does that by treating each item as a tree of JSON paths and maintaining an **inverted index** from paths and values to items. The design goes back to the 2015 VLDB paper on DocumentDB, Cosmos DB's predecessor; the current engine may differ in detail.

An analogy: the index at the back of a textbook. A book indexed on every word is easy to search but takes ages to update whenever a page changes. A book indexed on the 200 terms readers actually look up is almost as useful and much cheaper to maintain.

Where the analogy breaks: a textbook is printed once. A Cosmos DB item may be rewritten every night, and each rewrite updates its index entries again, so the cost of over-indexing repeats for ever.

The pieces of an indexing policy:

| Setting | What it does | ShopScale use |
|---|---|---|
| `indexingMode` | `consistent` (index updated with each write) or `none` (no index; point reads only) | `consistent` on all three containers |
| `includedPaths` | Paths to index. `/*` means everything | Opt-in list of queried paths |
| `excludedPaths` | Paths not to index. Exclusions override broader inclusions | `/*` excluded on `catalog` and `carts`; `/"_etag"/?` is excluded by default |
| **Range index** | The default index kind for included paths; serves equality, range, `ORDER BY` on one property, `JOIN` and string functions | Every included path |
| **Composite index** | An index over several properties in a given order and direction | Filter-plus-sort and multi-property `ORDER BY` |
| Spatial, vector, full-text | Specialised indexes for those query types | Not used here; vector search is covered in the Azure AI Playbook's [Giving AI your data (RAG)](#azure-rag-search) |

Two rules drive tuning:

1. **Every included path costs on every write.** Index maintenance is a large share of write RUs on big items. Excluding paths you never filter or sort on cuts write cost, sometimes by half, as the pie chart in the crisis showed.
2. **Queries on excluded paths still work, but scan.** A filter on a non-indexed path makes the query load and examine items rather than seek the index, which costs more RUs. That's fine for a rare admin query in one partition; it's terrible on a hot path. Use **index metrics** to check which paths a query used.

#### Worked example: the re-pricing night in numbers

Using Jyoti's measured charges and the nightly job's illustrative four-hour window:

| | Default policy | Opt-in policy |
|---|---|---|
| RUs per price patch | about 28 | about 13 |
| Patches per night | 2 million | 2 million |
| RUs per night | about 56 million | about 26 million |
| RU/s needed to finish in 4 hours (14,400 seconds) | about 3,900 | about 1,800 |

The opt-in policy saves about 2,100 RU/s for four hours every night, before counting the shopper writes that also got cheaper. And nothing a shopper does got slower, because none of their queries filtered on the attributes bag.

> **Boundary check:** excluding a path doesn't make queries on it fail; it makes them scan, and scans in a large partition are expensive. Opt-in indexing is only safe when you know the query list, which is why the access-pattern table comes first.

**Edge cases and exceptions:**

- **`id` and `_ts` are always indexed** in consistent mode, even with `/*` excluded. An `ORDER BY c._ts` keeps working after you narrow the policy.
- **Arrays index every element.** Including `/variants/[]/colour/?` adds an index entry per variant. That's what you want for "products available in white"; it's also why the `variants` slice of the pie chart was so large.
- **Wildcards hide new properties.** An include like `/attributes/*` silently indexes every new attribute a merchant invents. Include the specific attributes you filter on.

#### Composite indexes

A **composite index** indexes a tuple of properties in a fixed order and direction, like a phone book sorted by surname then first name.

You need one when:

- **`ORDER BY` names two or more properties.** Without a matching composite index, such a query fails rather than running slowly.
- **A query filters on one property and sorts by another**, for example `WHERE c.type = 'userOrder' ORDER BY c.placedAt DESC`. A composite index on `(type ASC, placedAt DESC)` serves the filter and the sort together, which is much cheaper than a range index on each.
- **A query has filters on several properties**, especially equality plus a range. Put the equality properties first and the range property last.

The order and direction must match the query, or be its exact reverse: `(a ASC, b DESC)` serves `ORDER BY a ASC, b DESC` and `ORDER BY a DESC, b ASC`, but not `ORDER BY a ASC, b ASC`.

> **Boundary check:** a composite index serves the exact property order it was built with. Every new sort or filter combination on a hot path is a new composite, and each one adds write cost, so keep the list short and tied to named queries.

#### Changing the policy is online, and it costs RUs

You can change an indexing policy on a live container. Cosmos DB rebuilds the index in the background (an **index transformation**) using spare RUs. While it runs:

- writes keep working;
- queries on **newly added** paths may return incomplete results until the transformation finishes;
- queries on **removed** paths may stop using the index straight away.

So: add new indexes **before** the code that needs them ships, and remove old ones **after** the code that used them is gone. That's expand and contract again, the same discipline as [Chapter 9](#db-schema-migrations). You can watch progress through the container's index transformation progress; the scripts section shows how.

**Edge cases and exceptions:**

- **Overlapping policy changes** make progress hard to reason about, and how an in-flight transformation is handled is a detail to check in the current docs. Make one change, wait for 100%, then make the next.
- **Transformations use spare RUs.** On a container running near its limit, the rebuild crawls. Schedule big changes for quiet hours, or raise throughput for the duration.

ShopScale's tuned policies, in short (full JSON in the scripts section):

- **`catalog`**: exclude `/*`; include `/type`, `/merchantId`, `/categoryId`, `/brand`, `/price/amount`, `/stockBand`, `/status`, `/createdAt`, `/rating/average`; composite indexes for reviews newest first and for the merchant's product list.
- **`carts`**: exclude `/*`; include `/type`, `/status` and `/updatedAt` only. Almost every request is a point read, so indexing `lines` was pure cost.
- **`orders-view`**: exclude `/*`; include `/type`, `/status`, `/placedAt`; composite `(type ASC, placedAt DESC)` and `(type ASC, status ASC, placedAt DESC)`.

> **Mini-challenge:** the merchant dashboard runs `SELECT * FROM c WHERE c.pk = @pk AND c.type = 'merchantOrder' AND c.status = 'paid' ORDER BY c.placedAt DESC`. Which composite index serves it best, and does the partition key need to be in it?
>
> <details><summary>Answer</summary>
>
> `(type ASC, status ASC, placedAt DESC)`: equality filters first, then the sort property in the query's direction. The partition key doesn't need to be in the composite index, because the query is already routed to one logical partition by `pk`. Adding `pk` wouldn't hurt the read, but every extra indexed property costs a little on each write.
>
> </details>

### Consistency levels in depth

**In plain English:** when data is copied to several servers and regions, a read may land on a copy that hasn't caught up. The consistency level is the promise about how out of date that copy is allowed to be, and stronger promises cost more time and RUs.

Every Cosmos DB physical partition is a replica set, and every multi-region account replicates each partition to every region. **Consistency level** decides what a read is allowed to return while replication is in flight. It's set as an account default and can be **relaxed** (never strengthened) per request.

An analogy: a company noticeboard copied to several office branches. **Strong** means nobody may read the board until every branch has the new notice. **Eventual** means each branch pins it up whenever the courier arrives, and you might read an older board. The levels in between are promises about *which* older boards you might see.

Where the analogy breaks: on a real noticeboard everyone sees the same board in one branch. Under Session consistency, two people standing at the same branch can legitimately see different boards: the one who pinned the notice sees it, the other may not yet.

From strongest to weakest:

| Level | What a reader is promised | Read RU cost, relative | Write latency in multi-region | Notes |
|---|---|---|---|---|
| **Strong** | Linearisable: every read sees the latest committed write, everywhere | About 2× the relaxed levels (documented; check the current docs) | Includes the round trip to the other regions, because writes commit across regions | Not available with multi-region writes; see the current docs for region-distance rules |
| **Bounded staleness** | Reads lag writes by at most K versions or T time, and stay in order | About 2×, like Strong | Local commit; the bound throttles writes if replication falls too far behind | You choose K and T within documented minimums |
| **Session** (default) | Within one session: read-your-writes, monotonic reads, monotonic writes, consistent prefix | 1× | Local commit | The guarantee is scoped to whoever holds the **session token** |
| **Consistent prefix** | You never see writes out of order, but may see an old prefix | 1× | Local commit | Batch writes in a transaction appear together |
| **Eventual** | Replicas converge eventually; reads may go backwards | 1×, the cheapest | Local commit | Fine for counts, likes, non-critical feeds |

Why do Strong and Bounded staleness reads cost about double? Because to guarantee freshness, a read must consult more than one replica (a quorum) rather than any single one. The relaxed levels read from one replica. Check the current docs for the exact mechanics and pricing in your configuration.

```mermaid
quadrantChart
  title Consistency levels, guarantee strength vs latency and RU cost
  x-axis Low latency and RU cost --> High latency and RU cost
  y-axis Weak guarantee --> Strong guarantee
  quadrant-1 Pay for certainty
  quadrant-2 Best value
  quadrant-3 Cheap and loose
  quadrant-4 Avoid
  Strong: [0.90, 0.95]
  Bounded staleness: [0.70, 0.78]
  Session: [0.22, 0.62]
  Consistent prefix: [0.15, 0.38]
  Eventual: [0.08, 0.15]
```

*Session sits in the "best value" quadrant because it gives each user the guarantee they notice, read-your-writes, at relaxed-level cost.*

#### What Strong would really have cost ShopScale

Vasant's proposal was reasonable, so take it seriously and price it:

- **Write latency.** With Central India and Southeast Asia both in the account, every add-to-cart would wait for both regions. That's the inter-region round trip, tens of milliseconds at best (illustrative; measure yours), added to every cart write, on top of a 300 ms checkout budget that already includes Azure SQL.
- **Read cost.** Cart and session reads are the highest-volume requests in the system. Doubling their RUs would undo a good part of Chapter 7's saving.
- **Availability.** Under Strong, a write needs the other region. If the link degrades, writes slow or fail rather than proceeding locally. Check the current docs for the exact behaviour during regional outages.
- **Future options.** Strong rules out multi-region writes for the account.

And the clincher: Strong solves a problem bigger than the one ShopScale had. The shopper doesn't need to see *everyone's* latest writes everywhere. They need to see **their own**. That's the Session guarantee, exactly.

> **Boundary check:** no Cosmos DB consistency level makes two separate items, or two containers, change together. Consistency is about how replicas of a write are seen; atomicity across items is `TransactionalBatch` inside one logical partition, and nothing beyond it.

**Edge cases and exceptions:**

- **Per-request settings only relax.** A request can ask for Eventual on a Session account, never Strong on a Session account. If one workload truly needs Strong, it needs an account set to Strong.
- **Bounded staleness is about lag, not order.** It caps how far behind a read can be (K versions or T time); when replication falls behind the bound, writes are slowed. Picking a tight bound to "nearly get Strong" moves the cost from reads to write availability.
- **Session is per token, not per person.** The same shopper on a phone and a laptop holds two tokens. The laptop may not see the phone's add for a moment; that's correct behaviour, and the UI should make a refresh feel natural.

#### Session tokens: why Session broke, and how to carry it

Session consistency works through a **session token**. Every write response carries a token that says, roughly, "this write is at position N in the log of partition key range R". The SDK stores the latest token per partition range inside the **`CosmosClient` instance** and sends it on later reads. A replica that hasn't caught up to that position won't answer with older data; the SDK waits or retries elsewhere (check the current docs for the exact retry behaviour across regions).

The guarantee holds for whoever presents the token. In ShopScale's bug, the add-to-cart happened in **pod A**'s client, and the read happened in **pod B**'s client. Pod B had never seen the token, so its read was effectively Consistent prefix, served by a lagging local replica.

```mermaid
sequenceDiagram
  participant U as Shopper in Singapore
  participant A as Cart API pod A, Southeast Asia
  participant B as Cart API pod B, Southeast Asia
  participant W as Cosmos DB write region, Central India
  participant R as Cosmos DB replica, Southeast Asia
  U->>A: add headphones to cart
  A->>W: replace cart item
  W-->>A: 200 with session token for range 7
  A-->>U: 200 and cookie with the session token
  Note over W,R: Replication to Southeast Asia still in flight
  U->>B: show my cart, cookie carries the token
  B->>R: read cart with session token from the cookie
  R->>R: replica is behind the token position
  R-->>B: not yet, SDK retries or waits
  B->>R: retry read
  R-->>B: 200 cart with the headphones
  B-->>U: cart page, item present
```

*The fix: the session token travels with the shopper in a cookie, so any pod in any region can honour read-your-writes. Before the fix, pod B read without a token and got the stale cart.*

How ShopScale carries the token:

1. After any Cosmos DB write, the cart API reads the session token from the response (`response.Headers.Session`) and returns it to the client in a cookie or response header, scoped to the cart container.
2. On every later request, the API takes the token from the cookie and passes it to reads through `ItemRequestOptions.SessionToken` (or `QueryRequestOptions.SessionToken`).
3. Services that call each other forward it in an HTTP header (ShopScale uses `x-shopscale-cosmos-session`), so the checkout service reading the cart sees the cart the shopper just changed.
4. Tokens are per partition range, and a token string can be long. Keep only the tokens for the containers that need read-your-writes, and treat them as opaque.

Two extra measures make it robust:

- **Regional affinity.** Azure Front Door keeps a shopper on the same regional deployment while it's healthy, which reduces cross-region hops. It's an optimisation, not the guarantee; the token is the guarantee.
- **Read from the write response.** After add-to-cart, the API returns the updated cart in the response. The next page renders from that, so most of the time the read-after-write never hits a replica at all.

> **Boundary check:** the token guarantees the reader waits for **this client's** writes. It can't make a lagging replica faster: if replication to Southeast Asia is minutes behind during a regional problem, token-carrying reads wait or fail over, and the 300 ms budget is at risk. Watch the session-not-available count in script 11.

**Edge cases and exceptions:**

- **Tokens are per container.** A token from `carts` means nothing to `orders-view`. Store one per container that needs read-your-writes, not one per shopper.
- **Cookies have size limits.** A token lists positions per partition key range, and grows as a container splits. Keep the cookie for the containers that need it, and fall back to "return the write's result" if it would be too large.
- **A service that drops the header** silently downgrades the next read. Add the forwarding to the shared HTTP client handler, not to each call.

> **Mini-challenge:** after the fix, Singapore complaints stop, but checkout occasionally shows a cart missing the last item added. The cart API returns the cookie correctly. Where is the token being lost?
>
> <details><summary>Answer</summary>
>
> Between services. The browser sends the cookie to the cart API, but checkout reads the cart on the server side; if checkout doesn't forward `x-shopscale-cosmos-session` to the cart service (or reads Cosmos DB directly without the token), its read is back to "any replica". Forward the header in the shared HTTP client, and have checkout re-read with the token.
>
> </details>

> **Aha!** "Session consistency" means "consistency for whoever holds the session token", not "consistency for the user". In a stateless, multi-pod, multi-region app, the token is a piece of user state. Treat it like one.

> 🔗 **Deep dive:** the same pattern for stateless servers is described in the System Design track's [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers), and optimistic concurrency with ETags is in [Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates).

#### Multi-region writes and conflicts

So far ShopScale has one **write region** and one **read region**. Every write from Singapore travels to Central India. The next question in the review is: why not let Southeast Asia accept writes too? That's **multi-region writes** (sometimes called multi-master).

**The everyday analogy:** two branch offices each allowed to edit the same shared diary. Each branch is fast because it never waits for the other, but when the couriers swap pages, two people may have booked the same 3 p.m. slot, and someone has to decide who keeps it. Where the analogy breaks: a person can phone the other branch. Cosmos DB resolves the clash by a rule fixed when the container was created, without asking anyone.

What you gain:

- **Local write latency** in every region.
- **Write availability** when a region fails, without waiting for a failover.

What you take on:

- **Conflicts.** Two regions can accept writes to the same item at nearly the same time. When replication meets them, one must win, or they must be merged.
- **No Strong consistency.** Strong isn't offered with multi-region writes.
- **Cost.** Every write region is billed for write throughput; check the current pricing docs.

Cosmos DB resolves conflicts by a **conflict resolution policy** set on the container when it's created:

- **Last writer wins (LWW)**, the default: the version with the highest value of a numeric path wins. By default that's the system timestamp `_ts`; you can choose your own numeric property, such as a version counter.
- **Custom**: a merge stored procedure you write runs on conflict. If no procedure is registered, or it fails, conflicts go to the **conflicts feed** for your application to resolve.

```mermaid
flowchart TD
  W1["Write in Central India:<br/>cart adds headphones"]
  W2["Write in Southeast Asia:<br/>same cart adds a case"]
  W1 --> D["Replication finds<br/>two versions of one item"]
  W2 --> D
  D --> P{"Conflict resolution<br/>policy on the container"}
  P -->|"Last writer wins"| LWW["Higher _ts or version wins.<br/>The other add is lost"]
  P -->|"Custom merge procedure"| MERGE["Procedure unions the<br/>two line lists"]
  P -->|"Custom, no procedure"| FEED["Both kept in the<br/>conflicts feed for the app"]
```

*For a cart with embedded lines, last-writer-wins silently drops one of two concurrent adds. That's the real cost of multi-region writes for this model.*

For carts, LWW is dangerous: a shopper adding items from a phone and a laptop at the same moment, routed to different regions, would lose one item. The options are a custom merge procedure, or remodelling lines as separate items (then concurrent adds are different items and don't conflict, but the cart is no longer one point read).

ShopScale's decision for now: **stay single-write-region**. The extra write latency from Singapore to Central India fits inside the 300 ms budget, the model stays simple, and Session consistency with token propagation fixes the bug. The decision record notes the trigger for revisiting: if a third region in a farther geography is added, or if write latency becomes the top complaint.

> **Boundary check:** multi-region writes buys local write latency and write availability. It doesn't make concurrent changes safe; it makes them **possible**, and your conflict policy decides what is lost.

**Edge cases and exceptions:**

- **`_ts` is a weak tie-breaker.** Two writes in the same second have the same `_ts`. Use a version you increment, as script 10 shows, if "last" must mean something.
- **Delete against update.** One region deletes a saved item while another edits it. Decide in advance whether the delete wins; under LWW the answer depends on timestamps, not intent.
- **Custom merge procedures must be deterministic** and fast, because they run during replication. A procedure that reads other items or the clock can resolve the same conflict differently in different regions.

> 🔗 **Deep dive:** multi-region active-active design and conflict handling at the architecture level are in the Services track's [Q45. Design multi-region active-active for SwiftBite. How do you resolve write conflicts?](#services-interview-principal/h-q45-design-multi-region-active-active-for-swiftbite-how-do-you-resolve-write-conflicts). Regional failover and BCDR choices for data are in [Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).

#### Choosing the level per workload

The account default is **Session**. Requests can relax it. ShopScale's map:

```mermaid
mindmap
  root((ShopScale consistency map))
    Session, the default
      Cart reads and writes
      Session lookups
      My orders after placing an order
    Consistent prefix
      Merchant dashboard order lists
    Eventual
      Review counts and rating summaries
      Search index sync consumers
      Analytics exports
    Strong
      Not used in Cosmos DB
      Money lives in Azure SQL and PostgreSQL
```

*The rule: pick the weakest level whose anomalies no user would notice or be harmed by. Money and stock never depended on Cosmos DB consistency; they live in the relational engines.*

> **Interview tip:** when asked "which consistency level would you choose?", answer with a table of data and the anomaly each can tolerate, not a single level. Then say which data shouldn't be in an eventually replicated store at all.

> **Mini-challenge:** the merchant dashboard reads at Consistent prefix. A merchant refreshes twice in a second, with the two reads served by replicas at different positions. Could the second refresh show **fewer** paid orders than the first? Would Session prevent it?
>
> <details><summary>Answer</summary>
>
> Yes. Consistent prefix promises you never see writes out of order, not that two reads never go backwards; the second replica can simply be further behind. Session would prevent it for the same client (monotonic reads), as long as the dashboard carries its token between refreshes. For a dashboard, the cheap fix is to carry the token, not to raise the level.
>
> </details>

### The redesigned containers

Putting partitioning (Chapter 7) and modelling (this chapter) together:

| Container | Key | Item types | Indexing | Change feed | Consistency |
|---|---|---|---|---|---|
| `catalog` | `/productId` | `product` (variants, price, stock band and review summary embedded), `review` | Opt-in, 9 paths, 2 composites | All versions and deletes, for price history and search sync | Session; review summaries read as Eventual |
| `carts` | `/tenantId`, then `/userId` | `cart` (lines embedded), `session`, `savedItem` | Opt-in, 3 paths | Latest version, for abandonment analytics | Session, token in a cookie |
| `orders-view` | Synthetic `/pk` | `userOrder` (pk `u:userId`), `merchantOrder` (pk `m:merchantId:day`) | Opt-in, 3 paths, 2 composites | Latest version, feeds the merchant projection | Session for shoppers, Consistent prefix for dashboards |

```mermaid
erDiagram
  CATALOG_PRODUCT ||--o{ CATALOG_REVIEW : "same pk productId"
  CARTS_CART }o--o{ CATALOG_PRODUCT : "lines copy name and price"
  CARTS_CART ||--|| CARTS_SESSION : "same pk tenantId and userId"
  CARTS_CART ||--o{ CARTS_SAVEDITEM : "same pk tenantId and userId"
  ORDERS_USERORDER ||--|| ORDERS_MERCHANTORDER : "projected by change feed"
  CATALOG_PRODUCT {
    string id "equals productId"
    string productId "partition key"
    string type "product"
    string merchantId
    object variants "embedded array"
    object price
    string stockBand
  }
  CARTS_CART {
    string id "cart"
    string tenantId "key level 1"
    string userId "key level 2"
    object lines "embedded array"
  }
  ORDERS_USERORDER {
    string id "orderId"
    string syntheticKey "path pk, u then userId"
    datetime placedAt
    string status
    long version
  }
  ORDERS_MERCHANTORDER {
    string id "orderId"
    string syntheticKey "path pk, m then merchantId then day"
    string status
    datetime placedAt
  }
```

*The three containers and how their items relate. Relationships across containers are maintained by copies and projections, never by joins at read time.*

> **Boundary check:** this design is right for ShopScale's request table in month 7. Each new access pattern must be checked against it: if it fits one container's key, add a query; if not, add a projection; never add a client-side join across containers, which is where month 6 began.

## Boundaries, trade-offs and anti-patterns

### When to use it

These modelling techniques earn their keep when:

- **Embedding**: the child set is bounded, owned and read with the parent. Cart lines, product variants, an order's lines and status.
- **Polymorphic containers**: several item types share a partition key and a request reads or updates them together, possibly atomically with `TransactionalBatch`.
- **Change feed materialised views**: you have two or more access patterns over the same data that want different partition keys. Shopper versus merchant, user versus device type, product versus category.
- **All versions and deletes**: you need every intermediate state or hard deletes downstream (price history, audit, exact replication, search index removal) and you can run continuous backup.
- **Opt-in indexing with composites**: write-heavy containers with large or irregular items, and a known, stable set of queries.
- **Session consistency with token propagation**: user-facing data where each user must see their own writes, in a stateless, multi-instance or multi-region app.

### When NOT to use it

- **Don't embed** unbounded or shared data. "All reviews in the product item" and "all orders in the user item" are classic item-size time bombs.
- **Don't build a view** when one container with the right key already serves every pattern. Each view is another thing to keep correct, monitor and rebuild.
- **Don't use the change feed as a business event bus.** It reflects item state, not intent, and it has no global order. Publish domain events deliberately (outbox) when other teams depend on them.
- **Don't use all versions and deletes** when latest version plus soft deletes would do. It adds the continuous backup dependency and a retention window your consumers must stay inside.
- **Don't opt out of indexing** on a container whose queries are still changing weekly. Start broad in development, measure, then narrow before production load.
- **Don't choose Strong** to fix a read-your-writes bug. Fix the session. And **don't put money in an eventually replicated store** and hope consistency levels make it safe; ShopScale's ledger lives in PostgreSQL for a reason ([Chapter 5](#db-postgres-mvcc)).
- **Don't enable multi-region writes** for data whose concurrent updates can't be merged safely, unless you've designed the merge.

### Hard boundaries and costs

| Boundary | Value or behaviour | Design response |
|---|---|---|
| Item size | Capped; check the current docs | Bound every embedded array; reference beyond the bound |
| Transactions | `TransactionalBatch` and stored procedures within one logical partition only | Co-locate items that must change atomically |
| Change feed order | Per partition key value only | Version every projected item; tolerate out-of-order |
| Change feed delivery | At least once with the processor | Idempotent handlers |
| Latest version mode | No deletes, intermediate versions may collapse | Soft delete plus TTL, or use all versions and deletes |
| All versions and deletes | Needs continuous backup; history only within the backup window; .NET SDK 3.60.0 or later for the pull model | Alert on consumer lag well inside the window |
| Change feed reads | Consume the container's RUs | Low-priority consumers; size throughput for them |
| Indexing policy | One per container; changes rebuild online using spare RUs | Add before use, remove after; watch transformation progress |
| `ORDER BY` on several properties | Needs a matching composite index | Ship composites with the query |
| Strong and Bounded staleness | About double read RUs; Strong not available with multi-region writes | Use only where the anomaly matters |
| Session | Guarantee scoped to the session token holder | Propagate the token across pods, services and regions |
| Multi-region writes | Conflicts, resolved by LWW or custom policy set at container creation | Choose the policy and the model together |

The anti-patterns that cost ShopScale in month 7:

1. **Mirror containers that copy the write model.** Fix: one view container shaped by the readers' questions.
2. **Nightly copies for user-facing data.** Fix: event-driven projections with seconds of lag, and the UI showing the shopper's own write from the write response.
3. **Default indexing on a write-heavy container.** Fix: opt-in paths and composites, measured with index metrics.
4. **Session consistency without session state.** Fix: carry the token in a cookie and in a service-to-service header.
5. **"Make it Strong" as a reflex.** Fix: a per-data consistency map and a decision record.

> **Mini-challenge:** Vasant proposes storing each shopper's full order history inside one `userProfile` item, "so My orders is a single point read". A frequent shopper has 600 orders. Which rule from the lists above does this break, and what's the better design?
>
> <details><summary>Answer</summary>
>
> "Don't embed unbounded data." Order history grows for ever, so the profile item grows towards the size cap, and every new order rewrites and re-indexes the whole history. Keep one `userOrder` item per order under `pk u:userId`, and read "My orders" as one single-partition query with a composite index on `(type, placedAt DESC)`, paged.
>
> </details>

## Cross-engine comparison

The same modelling problems show up in every engine. The tools differ.

**In plain English:** every engine can store nested data, keep copies for readers and offer weaker or stronger reads. The difference is who does the work: relational engines do more for you inside one server; Cosmos DB does less, but across regions and at any scale.

| Concern | Azure SQL Database and SQL Server | Azure Database for PostgreSQL flexible server | Azure Cosmos DB for NoSQL |
|---|---|---|---|
| **Embedding child data** | Normalised tables by default; the native `json` type is GA in Azure SQL and SQL Server 2025, with `JSON_OBJECTAGG` and `JSON_ARRAYAGG` | `jsonb` columns with GIN indexes; arrays and composite types | The natural shape: nested JSON in one item |
| **Several types in one store** | Table-per-hierarchy with a discriminator column (EF Core's default inheritance mapping) | Same, or table inheritance | `type` discriminator in one container |
| **Materialised views** | **Indexed views**, maintained synchronously inside the writing transaction, with many restrictions | `MATERIALIZED VIEW`, refreshed on demand (`REFRESH ... CONCURRENTLY` needs a unique index) | Built by you from the change feed, asynchronously, with any key |
| **Change capture** | Change data capture, change tracking; change event streaming in SQL Server 2025 is in preview | Logical decoding and logical replication | Change feed, latest version or all versions and deletes |
| **Index tuning** | Choose non-clustered indexes, included columns and filters; each index costs writes and log | Choose B-tree, GIN, BRIN, partial and expression indexes; each costs writes and WAL | Everything indexed by default; you opt paths **out** and add composites |
| **Read consistency, one region** | Isolation levels; RCSI on by default in Azure SQL Database | Isolation levels with MVCC; Read Committed default | Five consistency levels, Session by default |
| **Read-your-writes on replicas** | Readable secondaries and geo-replicas are asynchronous; route reads that must be fresh to the primary | Replicas are asynchronous; PostgreSQL 19's `WAIT FOR LSN` lets a standby read wait for a given position | Session token carries the position; the SDK enforces it |
| **Multi-region writes** | No: one primary, with geo-replication or failover groups for DR | No: one primary; multi-primary needs third-party tooling | Yes, with conflict resolution policies |

Two patterns deserve a closer look because they're the relational answers to this chapter's problems.

**SQL Server's indexed view** is a synchronous materialised view. It's always consistent with its base tables, because the engine updates it inside each writing transaction. That's also its cost: every insert into `dbo.Orders` pays to maintain the view, under the same locks. Gangadhar considered one for the merchant dashboard before the Cosmos DB view existed:

```sql
-- Azure SQL Database: a synchronous per-merchant, per-day order count (illustrative)
CREATE VIEW dbo.vMerchantDailyOrders
WITH SCHEMABINDING
AS
SELECT o.MerchantId,
       o.OrderDate,
       o.Status,
       COUNT_BIG(*)            AS OrderCount,
       SUM(o.TotalAmount)      AS TotalAmount   -- TotalAmount must be NOT NULL for an indexed view
FROM dbo.Orders AS o
GROUP BY o.MerchantId, o.OrderDate, o.Status;
GO
CREATE UNIQUE CLUSTERED INDEX IX_vMerchantDailyOrders
    ON dbo.vMerchantDailyOrders (MerchantId, OrderDate, Status);
```

It's a good fit for aggregates read on the same database. It's a poor fit for "every order for merchant 40017 today, newest first, at flash-sale write rates", because the view's hot row for that merchant and day becomes a contention point for every checkout transaction ([Chapter 4](#db-concurrency) covers why).

**PostgreSQL** offers the opposite trade. A materialised view is refreshed when you say so, so it's cheap on writes and stale between refreshes. And for the read-your-writes problem on replicas, PostgreSQL 19 adds `WAIT FOR LSN`, which is the relational cousin of a session token:

```sql
-- PostgreSQL: on the primary, after the write, capture the position
SELECT pg_current_wal_lsn();          -- returned to the client with the write response

-- On a standby, before reading: wait until replay reaches that position.
-- Shape only: check the PostgreSQL 19 docs for the exact syntax and timeout options.
WAIT FOR LSN '0/3A1F2B8';
SELECT * FROM ledger.entries WHERE account_id = 42 ORDER BY entry_id DESC LIMIT 20;
```

The idea is identical to Cosmos DB's session token: carry "the position of my write" with the user, and make the replica prove it has caught up before answering.

> 🔗 **Deep dive:** isolation levels are not consistency levels, and the difference matters in interviews. See [Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models) in the System Design track, and this track's [Chapter 4](#db-concurrency) for SQL Server isolation and [Chapter 5](#db-postgres-mvcc) for PostgreSQL MVCC.

## Scripts and Azure tuning

All .NET examples use the **.NET SDK v3** (`Microsoft.Azure.Cosmos`) with a singleton `CosmosClient` set up as in [Chapter 7](#db-cosmos-partitioning).

### 1. Item models

A `catalog` product with embedded variants, price, stock band and review summary:

```json
{
  "id": "p-hp900",
  "productId": "p-hp900",
  "type": "product",
  "merchantId": "40017",
  "categoryId": "audio-headphones",
  "brand": "Acoustica",
  "name": "HP900 wireless headphones",
  "status": "active",
  "price": { "amount": 99.00, "currency": "USD", "listAmount": 129.00 },
  "stockBand": "low",
  "rating": { "average": 4.4, "count": 1873 },
  "variants": [
    { "variantId": "v-hp900-blk", "colour": "black", "sku": "HP900-BLK" },
    { "variantId": "v-hp900-wht", "colour": "white", "sku": "HP900-WHT" }
  ],
  "attributes": { "driverMm": 40, "batteryHours": 30, "anc": true },
  "description": "Long marketing copy that nobody filters on...",
  "createdAt": "2026-03-02T10:00:00Z",
  "version": 41
}
```

A review in the same logical partition:

```json
{
  "id": "r-0193f0a2",
  "productId": "p-hp900",
  "type": "review",
  "userId": "u-81233",
  "stars": 5,
  "title": "Great for flights",
  "createdAt": "2026-06-07T08:12:44Z"
}
```

A `userOrder` and its projected `merchantOrder` in `orders-view`:

```json
{
  "id": "o-7741203",
  "pk": "u:u-81233",
  "type": "userOrder",
  "userId": "u-81233",
  "merchantId": "40017",
  "placedAt": "2026-06-05T19:44:02Z",
  "status": "shipped",
  "total": { "amount": 99.00, "currency": "USD" },
  "lines": [ { "productId": "p-hp900", "variantId": "v-hp900-blk", "name": "HP900 wireless headphones", "qty": 1, "unitPrice": 99.00 } ],
  "payment": { "state": "captured" },
  "shipment": { "carrier": "carrier-12", "trackingState": "in_transit" },
  "version": 7
}
```

```json
{
  "id": "o-7741203",
  "pk": "m:40017:2026-06-05",
  "type": "merchantOrder",
  "merchantId": "40017",
  "userId": "u-81233",
  "placedAt": "2026-06-05T19:44:02Z",
  "status": "shipped",
  "total": { "amount": 99.00, "currency": "USD" },
  "lineCount": 1,
  "sourceVersion": 7
}
```

The `userOrder` keeps the source `version` from Azure SQL, and the `merchantOrder` records which `userOrder` version it was built from. Both make replays harmless.

### 2. One query, several types

```csharp
public async Task<ShopperState> GetShopperStateAsync(string tenantId, string userId, string? sessionToken, CancellationToken ct)
{
    var pk = new PartitionKeyBuilder().Add(tenantId).Add(userId).Build();
    var query = new QueryDefinition(
        "SELECT * FROM c WHERE c.type IN ('cart', 'session', 'savedItem')");

    using FeedIterator<JObject> it = _carts.GetItemQueryIterator<JObject>(query,
        requestOptions: new QueryRequestOptions { PartitionKey = pk, SessionToken = sessionToken });

    var state = new ShopperState();
    while (it.HasMoreResults)
    {
        foreach (JObject item in await it.ReadNextAsync(ct))
        {
            switch ((string?)item["type"])
            {
                case "cart":      state.Cart = item.ToObject<Cart>(); break;
                case "session":   state.Session = item.ToObject<Session>(); break;
                case "savedItem": state.Saved.Add(item.ToObject<SavedItem>()!); break;
                default:          break;   // unknown types are ignored, so new types can roll out safely
            }
        }
    }
    return state;
}
```

The `default` branch matters: when a new item type is added to the container, old code versions must ignore it rather than crash.

### 3. Atomic changes inside one shopper's partition

Moving a saved item into the cart is two item changes that must happen together. Both items share the hierarchical key, so `TransactionalBatch` makes it atomic:

```csharp
public async Task<string?> MoveSavedToCartAsync(string tenantId, string userId, SavedItem saved, Cart cart, string cartEtag, CancellationToken ct)
{
    var pk = new PartitionKeyBuilder().Add(tenantId).Add(userId).Build();
    cart.AddLine(saved.ProductId, saved.VariantId, saved.Name, saved.UnitPrice, qty: 1);

    TransactionalBatchResponse result = await _carts.CreateTransactionalBatch(pk)
        .ReplaceItem(cart.Id, cart, new TransactionalBatchItemRequestOptions { IfMatchEtag = cartEtag })
        .DeleteItem(saved.Id)
        .ExecuteAsync(ct);

    if (result.StatusCode == System.Net.HttpStatusCode.PreconditionFailed)
        throw new ConcurrencyException("Cart changed since it was read; reload and retry.");
    if (!result.IsSuccessStatusCode)
        throw new InvalidOperationException($"Batch failed with {result.StatusCode}");

    return result.Headers.Session;   // hand back to the caller for the cookie
}
```

### 4. Carrying the session token

A small ASP.NET Core helper reads the token from a cookie or a forwarded header, and writes the newest token back after each write:

```csharp
public sealed class CosmosSessionAccessor(IHttpContextAccessor http)
{
    private const string Cookie = "ss_cart_session";
    private const string Header = "x-shopscale-cosmos-session";

    public string? Current =>
        http.HttpContext?.Request.Headers[Header].FirstOrDefault()
        ?? http.HttpContext?.Request.Cookies[Cookie];

    public void Update(string? token)
    {
        if (string.IsNullOrEmpty(token) || http.HttpContext is null) return;
        http.HttpContext.Response.Cookies.Append(Cookie, token, new CookieOptions
        {
            HttpOnly = true, Secure = true, SameSite = SameSiteMode.Lax,
            MaxAge = TimeSpan.FromHours(12)
        });
        http.HttpContext.Response.Headers[Header] = token;
    }
}

// Add to cart: optimistic concurrency, then hand the token back.
ItemResponse<Cart> write = await _carts.ReplaceItemAsync(cart, "cart", pk,
    new ItemRequestOptions { IfMatchEtag = etag }, ct);
_session.Update(write.Headers.Session);

// Any later read, in any pod or region:
ItemResponse<Cart> read = await _carts.ReadItemAsync<Cart>("cart", pk,
    new ItemRequestOptions { SessionToken = _session.Current }, ct);
```

When the checkout service calls the cart service, it forwards `x-shopscale-cosmos-session` unchanged. Treat the token as opaque: don't parse it, and don't log it with user identifiers.

### 5. Projector 1: events to `userOrder`, idempotently

```csharp
public async Task ProjectAsync(OrderEvent evt, CancellationToken ct)
{
    var pk = new PartitionKey($"u:{evt.UserId}");
    UserOrder? current = null;
    string? etag = null;

    try
    {
        ItemResponse<UserOrder> existing = await _view.ReadItemAsync<UserOrder>(evt.OrderId, pk, cancellationToken: ct);
        current = existing.Resource;
        etag = existing.ETag;
    }
    catch (CosmosException ex) when (ex.StatusCode == System.Net.HttpStatusCode.NotFound) { }

    if (current is not null && current.Version >= evt.Version)
        return;   // duplicate or out-of-order older event: nothing to do

    UserOrder next = UserOrder.Apply(current, evt);   // pure function: state plus event gives new state

    try
    {
        if (etag is null)
            await _view.CreateItemAsync(next, pk, cancellationToken: ct);
        else
            await _view.ReplaceItemAsync(next, next.Id, pk, new ItemRequestOptions { IfMatchEtag = etag }, ct);
    }
    catch (CosmosException ex) when (ex.StatusCode is System.Net.HttpStatusCode.Conflict
                                                   or System.Net.HttpStatusCode.PreconditionFailed)
    {
        throw new RetryableProjectionException(evt.OrderId, ex);   // re-read and re-apply on retry
    }
}
```

### 6. Projector 2: the change feed processor, with an estimator

```csharp
Container ordersView = cosmos.GetContainer("shop", "orders-view");
Container leases = cosmos.GetContainer("shop", "leases");

ChangeFeedProcessor processor = ordersView
    .GetChangeFeedProcessorBuilder<ViewItem>("merchant-projection", HandleChangesAsync)
    .WithInstanceName($"{Environment.MachineName}-{Environment.ProcessId}")
    .WithLeaseContainer(leases)
    .WithPollInterval(TimeSpan.FromSeconds(1))
    .WithMaxItems(200)
    .Build();

await processor.StartAsync();

async Task HandleChangesAsync(ChangeFeedProcessorContext ctx, IReadOnlyCollection<ViewItem> changes, CancellationToken ct)
{
    // The feed also carries the merchantOrder items this projector writes. Skip them, or it loops.
    foreach (ViewItem item in changes.Where(c => c.Type == "userOrder"))
    {
        var m = MerchantOrder.From(item);   // pk = m:{merchantId}:{placedAt:yyyy-MM-dd}
        await ordersView.UpsertItemAsync(m, new PartitionKey(m.Pk),
            new ItemRequestOptions { PriorityLevel = PriorityLevel.Low }, ct);
    }
    // Returning normally checkpoints the lease. Throwing means the batch is retried.
}

// Lag estimator: feed this to a metric and alert on it.
ChangeFeedEstimator estimator = ordersView.GetChangeFeedEstimator("merchant-projection", leases);
using FeedIterator<ChangeFeedProcessorState> states = estimator.GetCurrentStateIterator();
while (states.HasMoreResults)
    foreach (ChangeFeedProcessorState s in await states.ReadNextAsync())
        _metrics.RecordLag(s.LeaseToken, s.EstimatedLag);
```

The upsert is idempotent by construction: projecting the same `userOrder` twice produces the same `merchantOrder`. For stricter ordering, compare `sourceVersion` before writing, as in projector 1.

### 7. All versions and deletes on `catalog`: price history and search removal

The account must use **continuous backup** first (shape only; check the current docs for tiers and retention):

```bash
az cosmosdb update -g rg-shop-data -n cosmos-shopscale \
  --backup-policy-type Continuous --continuous-tier Continuous7Days
```

Then a pull-model consumer (shape only; check the current docs, .NET SDK 3.60.0 or later):

```csharp
FeedIterator<ChangeFeedItem<Product>> it = catalog.GetChangeFeedIterator<ChangeFeedItem<Product>>(
    savedContinuation is null ? ChangeFeedStartFrom.Now() : ChangeFeedStartFrom.ContinuationToken(savedContinuation),
    ChangeFeedMode.AllVersionsAndDeletes);

while (!ct.IsCancellationRequested)
{
    FeedResponse<ChangeFeedItem<Product>> page = await it.ReadNextAsync(ct);
    if (page.StatusCode == System.Net.HttpStatusCode.NotModified)
    {
        await SaveContinuationAsync(page.ContinuationToken);
        await Task.Delay(TimeSpan.FromSeconds(2), ct);
        continue;
    }

    foreach (ChangeFeedItem<Product> change in page)
    {
        switch (change.Metadata.OperationType)
        {
            case ChangeFeedOperationType.Create:
            case ChangeFeedOperationType.Replace:
                if (change.Previous?.Price.Amount != change.Current.Price.Amount)
                    await _priceHistory.AppendAsync(change.Current.ProductId,
                        change.Previous?.Price.Amount, change.Current.Price.Amount, change.Metadata.Lsn);
                await _search.UpsertAsync(change.Current);
                break;

            case ChangeFeedOperationType.Delete:
                await _search.DeleteAsync(change.Previous?.ProductId ?? change.Metadata.Id);
                break;
        }
    }
    await SaveContinuationAsync(page.ContinuationToken);
}
```

Whether `Previous` is populated, and what metadata a delete carries, depends on the mode's current behaviour; check the docs before relying on either.

### 8. Indexing policies

`catalog`, opt-in with two composites:

```json
{
  "indexingMode": "consistent",
  "automatic": true,
  "includedPaths": [
    { "path": "/type/?" },
    { "path": "/merchantId/?" },
    { "path": "/categoryId/?" },
    { "path": "/brand/?" },
    { "path": "/price/amount/?" },
    { "path": "/stockBand/?" },
    { "path": "/status/?" },
    { "path": "/createdAt/?" },
    { "path": "/rating/average/?" }
  ],
  "excludedPaths": [
    { "path": "/*" },
    { "path": "/\"_etag\"/?" }
  ],
  "compositeIndexes": [
    [ { "path": "/type", "order": "ascending" }, { "path": "/createdAt", "order": "descending" } ],
    [ { "path": "/merchantId", "order": "ascending" }, { "path": "/status", "order": "ascending" }, { "path": "/createdAt", "order": "descending" } ]
  ]
}
```

`orders-view`:

```json
{
  "indexingMode": "consistent",
  "includedPaths": [
    { "path": "/type/?" },
    { "path": "/status/?" },
    { "path": "/placedAt/?" }
  ],
  "excludedPaths": [ { "path": "/*" } ],
  "compositeIndexes": [
    [ { "path": "/type", "order": "ascending" }, { "path": "/placedAt", "order": "descending" } ],
    [ { "path": "/type", "order": "ascending" }, { "path": "/status", "order": "ascending" }, { "path": "/placedAt", "order": "descending" } ]
  ]
}
```

Apply a policy and watch the transformation:

```bash
az cosmosdb sql container update -g rg-shop-data -a cosmos-shopscale -d shop -n catalog \
  --idx @catalog-index.json
```

```csharp
ContainerResponse c = await catalog.ReadContainerAsync(new ContainerRequestOptions { PopulateQuotaInfo = true });
string progress = c.Headers["x-ms-documentdb-collection-index-transformation-progress"];
Console.WriteLine($"Index transformation: {progress} percent");
```

### 9. Prove a query uses the index

```csharp
var opts = new QueryRequestOptions
{
    PartitionKey = new PartitionKey("m:40017:2026-06-05"),
    PopulateIndexMetrics = true,
    ConsistencyLevel = ConsistencyLevel.ConsistentPrefix   // relax for the dashboard
};
var q = new QueryDefinition(
    "SELECT c.id, c.status, c.total, c.placedAt FROM c " +
    "WHERE c.type = 'merchantOrder' AND c.status = @s ORDER BY c.placedAt DESC")
    .WithParameter("@s", "paid");

using FeedIterator<MerchantOrderRow> it = ordersView.GetItemQueryIterator<MerchantOrderRow>(q, requestOptions: opts);
FeedResponse<MerchantOrderRow> page = await it.ReadNextAsync();
Console.WriteLine($"RU {page.RequestCharge}");
Console.WriteLine(page.IndexMetrics);   // lists utilised and potential single and composite indexes
```

Index metrics add overhead; turn them on while tuning, not on every production request.

### 10. Consistency and multi-region settings

```bash
# Account default: Session (it's the default, but make it explicit in IaC).
az cosmosdb update -g rg-shop-data -n cosmos-shopscale --default-consistency-level Session

# Add the read region (failover priority 1).
az cosmosdb update -g rg-shop-data -n cosmos-shopscale \
  --locations regionName="Central India" failoverPriority=0 isZoneRedundant=true \
  --locations regionName="Southeast Asia" failoverPriority=1 isZoneRedundant=true

# Not enabled at ShopScale today. Shown so the decision record has the command.
# az cosmosdb update -g rg-shop-data -n cosmos-shopscale --enable-multiple-write-locations true
```

Relaxing per request, which is allowed; strengthening isn't:

```csharp
// Review summary on the product page: Eventual is fine.
var product = await catalog.ReadItemAsync<Product>(productId, new PartitionKey(productId),
    new ItemRequestOptions { ConsistencyLevel = ConsistencyLevel.Eventual });
```

If multi-region writes are ever enabled, the conflict policy must be set when each container is created:

```csharp
var props = new ContainerProperties("carts-mw", new List<string> { "/tenantId", "/userId" })
{
    ConflictResolutionPolicy = new ConflictResolutionPolicy
    {
        Mode = ConflictResolutionMode.LastWriterWins,
        ResolutionPath = "/version"   // a numeric version you increment, not wall-clock time
    }
};
```

### 11. KQL: confirm the fixes

Column names are **shape only; check the current docs**.

**Average write RUs per container, before and after the indexing change:**

```kusto
CDBDataPlaneRequests
| where TimeGenerated > ago(14d)
| where OperationName in ("Create", "Replace", "Upsert", "Patch")
| summarize AvgRU = avg(RequestCharge), Writes = count() by bin(TimeGenerated, 1d), CollectionName
| render timechart
```

**Session-lag reads.** A read that arrives with a session token at a replica that hasn't caught up can produce a 404 with a "read session not available" sub-status, which the SDK retries. A rising count says replication lag is hurting session reads:

```kusto
CDBDataPlaneRequests
| where TimeGenerated > ago(1d)
| where StatusCode == 404 and SubStatusCode == 1002
| summarize Count = count() by bin(TimeGenerated, 5m), RegionName, CollectionName
| render timechart
```

**"My orders" cost per view**, from the app's own telemetry (Application Insights dependency calls tagged with the page):

```kusto
AppDependencies
| where TimeGenerated > ago(1d)
| where Type == "Azure DocumentDB" and tostring(Properties.page) == "my-orders"
| summarize RU = sum(todouble(Properties.requestCharge)), Calls = count() by OperationId
| summarize p50RU = percentile(RU, 50), p95RU = percentile(RU, 95), AvgCalls = avg(Calls)
```

That last query depends on the app recording `requestCharge` as a custom property on each dependency; ShopScale's data-access wrapper does this.

```mermaid
gantt
  title Month 7 rollout, days are illustrative
  dateFormat YYYY-MM-DD
  axisFormat Day %j
  section Consistency
  Session token cookie and header          :c1, 2026-01-01, 4d
  Return updated cart in write responses   :c2, 2026-01-01, 3d
  section Indexing
  Add composite indexes to orders-view     :i1, 2026-01-03, 2d
  Opt-in policy on catalog and carts       :i2, after i1, 3d
  section Order history
  Outbox relay and projector 1             :o1, 2026-01-05, 7d
  Change feed projector 2                  :o2, after o1, 4d
  Backfill orders-view from Azure SQL      :o3, after o1, 3d
  Switch My orders to orders-view          :o4, after o2, 2d
  Retire the four mirror containers        :o5, after o4, 3d
```

### Production checklist

- [ ] The access-pattern table exists for every container, ranked by peak frequency, and every hot request maps to a point read or single-partition query.
- [ ] Every embedded array has a documented maximum length, enforced in code.
- [ ] Every container that holds several types filters by `type` in every query, and code ignores unknown types.
- [ ] Items that must change atomically share a logical partition and use `TransactionalBatch` with ETags.
- [ ] Every projected item carries a source version; every projector is idempotent and tolerates out-of-order input.
- [ ] Change feed projectors run with an estimator, and lag alerts fire well inside any retention window.
- [ ] Every view has a tested rebuild path from the source of truth.
- [ ] All versions and deletes is used only where history or deletes are required, and continuous backup is on for those accounts.
- [ ] Indexing policies are opt-in on write-heavy containers, with composites for every multi-property `ORDER BY` and filter-plus-sort.
- [ ] Index changes follow add-before-use and remove-after-use, and transformation progress is watched.
- [ ] A written consistency map says which level each data set needs, and why.
- [ ] Session tokens travel in a cookie for browsers and a forwarded header between services.
- [ ] Multi-region writes are enabled only with a conflict policy designed for the item model.

## War stories

> **War story:** *The projector that ate its own tail.* A team built a change feed projector that wrote summary items back into the same container it was reading. They forgot to filter by type. Every summary write appeared in the feed, triggered another summary write, and so on. RU consumption on the container climbed to its autoscale maximum within minutes, and shopper requests started getting 429s. **Lesson:** when a projector writes into the container it reads, filter its input by type (or write to a different container), and alert on projector write rate as well as lag.

> **War story:** *The index that vanished during the deploy.* A team replaced their indexing policy and, in the same release, shipped a query that depended on a new composite index. For the 40 minutes the index transformation took, the query either failed or returned partial results, and the dashboard showed empty order lists to merchants. **Lesson:** add indexes in one release, wait for the transformation to reach 100%, then ship the code that uses them. Remove indexes only after the code that used them is gone.

> **War story:** *Strong by accident.* A company set Strong consistency on a single-region account early on "because it's free with one region". Months later they added a second region for disaster recovery, without revisiting the setting. Every write now waited for the other region, and p99 write latency jumped by the inter-region round trip overnight. Nobody connected the latency jump to the region change for a week. **Lesson:** consistency level and region topology are one decision. Put both in the same decision record, and re-read it whenever you add a region.

## Interview corner

**Q1. When do you embed and when do you reference in Cosmos DB?**

Embed when the child data is read with the parent nearly every time, bounded, owned by the parent and changes with it: cart lines, product variants, an order's lines. Reference when it's unbounded, shared, changes on its own schedule or is paged: reviews, products referenced by carts, stock. The common middle path is to reference and copy the few display fields, then keep the copies fresh with the change feed. I'd always put a number on the maximum embedded array length. More in [Tier 1](#db-interview-tier1).

**Q2. How do you build an order history that serves shoppers and merchants, when they need different partition keys?**

Keep the source of truth where transactions are (ShopScale uses Azure SQL), publish order events through an outbox, and project them into a read container keyed by shopper. Then use that container's change feed to project a second item type keyed by merchant and day. Every projected item carries a source version so replays and out-of-order events are harmless, the projectors are idempotent, lag is measured with the change feed estimator, and the view can be rebuilt. The UI shows the shopper's own new order from the checkout response, so the seconds of lag never show. More in [Tier 2](#db-interview-tier2).

**Q3. Your Cosmos DB write RUs doubled. What do you check?**

The indexing policy first: by default every path is indexed, so large items with attribute bags and long text pay index maintenance on every write. I'd measure `RequestCharge` for a typical write, switch to an opt-in policy covering only queried paths, add composites for the sorts, verify with index metrics, and roll it out add-before-use. Then I'd check item size growth, unbounded arrays, and whether a projector is rewriting items unnecessarily. More in [Tier 2](#db-interview-tier2).

**Q4. A shopper in a second region doesn't see their own cart update. Strong or Session?**

Session. The shopper needs read-your-writes, which Session gives, at relaxed-level read cost and local write latency. Strong would add the inter-region round trip to every write, roughly double read RUs and rule out multi-region writes. The real bug is that the session token lives in one `CosmosClient`, and the next request hit a different pod. Return the token from writes in a cookie, forward it between services in a header, pass it on reads, and return the updated cart in the write response. More in [Tier 2](#db-interview-tier2).

**Q5. Would you enable multi-region writes for carts?**

Only with a conflict design. With lines embedded in one cart item, last-writer-wins would silently drop one of two concurrent adds from different regions. I'd either keep a single write region, which fits a 300 ms budget for most geographies, or use a custom merge procedure, or model lines as separate items so concurrent adds don't collide, accepting that the cart is then a query rather than a point read. I'd also note Strong is off the table with multi-region writes. More in [Tier 3](#db-interview-tier3).

## Check your understanding

1. Cart lines are embedded; product reviews are referenced. Name the test that separates them.

<details><summary>Answer</summary>

Boundedness, chiefly: a cart has at most 100 lines, while a popular product's reviews grow without limit. Reviews are also written by other people on their own schedule.

</details>

2. In latest version mode, a product is created, re-priced twice and deleted between two reads of the feed. What does a consumer see?

<details><summary>Answer</summary>

Possibly only the latest version before the delete, or nothing at all once it's deleted. Latest version mode collapses intermediate versions and never shows deletes; all versions and deletes would show all four changes.

</details>

3. A projector replays a batch after a crash. What stops it corrupting the view?

<details><summary>Answer</summary>

Idempotent, version-checked writes: each projected item carries the source version, and older or equal versions are ignored.

</details>

4. Why does excluding `/*` from the `carts` indexing policy barely affect reads?

<details><summary>Answer</summary>

Almost every `carts` request is a point read by `id` and partition key, which doesn't use the index. The few queries filter on `type`, `status` and `updatedAt`, which stay included.

</details>

5. A shopper adds an item on pod A and reads the cart on pod B in another region. Under Session consistency, what must pod B have to guarantee the item is there?

<details><summary>Answer</summary>

The session token from pod A's write response, carried in the shopper's cookie or a forwarded header and passed on the read.

</details>

6. Would you switch carts to multi-region writes with last-writer-wins?

<details><summary>Answer</summary>

Not with embedded lines: two concurrent adds in different regions would silently lose one. Keep a single write region, or design a merge (custom procedure, or lines as separate items) first.

</details>

## Key takeaways

1. **Model the questions, not the entities.** Write the access-pattern table first; every item shape must justify itself against it.
2. **Embed what's bounded, owned and read together; reference the rest**, copying display fields where that saves a lookup.
3. **One container can hold many item types** with a `type` discriminator. Co-locate what's read and changed together, and use `TransactionalBatch` for atomic changes inside a partition.
4. **The change feed builds materialised views.** Latest version for current state; all versions and deletes (GA 2026-06-02, continuous backup required) for history and deletes. Idempotent, versioned, measured, rebuildable.
5. **Indexing is a write tax.** Opt in to the paths you query, add composites for sorts, and add indexes before the code that needs them.
6. **Five consistency levels, Session by default.** Strong and Bounded staleness cost about double on reads; Strong rules out multi-region writes.
7. **Session consistency needs the session token to travel** with the user across pods, services and regions.
8. **Multi-region writes means conflicts.** Choose the resolution policy and the item model together.

You've now seen all three engines at depth. Next, [Chapter 9](#db-schema-migrations) turns to changing schemas without downtime, and [Chapter 10](#db-cloud-migrations) to moving whole databases. The rules of thumb from this chapter are collected on the [cheat sheet](#db-cheatsheet).

## Sources

- Microsoft Learn: [Data modelling in Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/nosql/modeling-data) and [Model and partition data using a real-world example](https://learn.microsoft.com/azure/cosmos-db/nosql/model-partition-example)
- Microsoft Learn: [Change feed in Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/change-feed), [Change feed modes](https://learn.microsoft.com/azure/cosmos-db/nosql/change-feed-modes) and [Change feed processor](https://learn.microsoft.com/azure/cosmos-db/nosql/change-feed-processor)
- Azure Cosmos DB blog: [All versions and deletes change feed mode is now generally available](https://devblogs.microsoft.com/cosmosdb/azure-cosmos-db-all-versions-and-deletes-change-feed-mode-is-now-generally-available/)
- Microsoft Learn: [Continuous backup with point-in-time restore](https://learn.microsoft.com/azure/cosmos-db/continuous-backup-restore-introduction)
- Microsoft Learn: [Indexing policies](https://learn.microsoft.com/azure/cosmos-db/index-policy), [Indexing overview](https://learn.microsoft.com/azure/cosmos-db/index-overview) and [Index metrics](https://learn.microsoft.com/azure/cosmos-db/nosql/index-metrics)
- Microsoft Learn: [Consistency levels in Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/consistency-levels) and [Manage consistency levels](https://learn.microsoft.com/azure/cosmos-db/nosql/how-to-manage-consistency)
- Microsoft Learn: [Configure multi-region writes](https://learn.microsoft.com/azure/cosmos-db/nosql/how-to-multi-master) and [Conflict types and resolution policies](https://learn.microsoft.com/azure/cosmos-db/conflict-resolution-policies)
- Microsoft Learn: [Transactional batch operations](https://learn.microsoft.com/azure/cosmos-db/nosql/transactional-batch) and [Optimistic concurrency control](https://learn.microsoft.com/azure/cosmos-db/nosql/database-transactions-optimistic-concurrency)
- Microsoft Learn: [Diagnose and troubleshoot "not found" exceptions](https://learn.microsoft.com/azure/cosmos-db/nosql/troubleshoot-not-found) (session-related 404 sub-statuses)
- Microsoft Learn: [Create indexed views](https://learn.microsoft.com/sql/relational-databases/views/create-indexed-views) and [JSON data type](https://learn.microsoft.com/sql/t-sql/data-types/json-data-type)
- PostgreSQL documentation: [Materialized views](https://www.postgresql.org/docs/current/rules-materializedviews.html) and the [PostgreSQL 19 release announcement](https://www.postgresql.org/about/news/postgresql-19-released-3449/) (`WAIT FOR LSN`)
- Shukla et al., "Schema-Agnostic Indexing with Azure DocumentDB", *Proceedings of the VLDB Endowment*, 2015
- Doug Terry, "Replicated Data Consistency Explained Through Baseball", *Communications of the ACM*, 2013 (the model behind Cosmos DB's consistency levels)
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly), chapters 5 and 11 on replication and streams
- Alex Petrov, *Database Internals* (O'Reilly), part II on replication and consistency
