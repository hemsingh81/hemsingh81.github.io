---
title: Chapter 8 · Advanced Cosmos DB modelling and consistency levels
track: Databases in Depth
date: 2026-12-02
summary: How ShopScale replaced order-history joins across containers with materialised views built from the change feed. Why indexing everything doubled its write RUs. How to choose between embedding and referencing, and keep several item types in one container. How the two change feed modes differ. And how the five consistency levels, session tokens and multi-region writes decide whether a shopper in a second region sees their own cart.
---

"I paid an hour ago. Your app says I have no orders." A shopper wrote this to ShopScale. The order was there, and so was the money. So who was right, the shopper or the app?

After this chapter, you can shape your data around the questions that people ask. You can also decide how old an answer may be, and what a fresher one costs.

## Learning objectives

After reading this page, you'll be able to:

- List the requests before you design items
- Choose between embedding and referencing
- Build read models with the change feed
- Tune the indexing policy to lower write cost
- Compare the five consistency levels

## In short

[Chapter 7](#db-cosmos-partitioning) decided **where** items live. This chapter decides three things: **what shape** they take, **how** they stay in sync, and **what a reader is allowed to see**.

The chapter rests on four ideas:

1. **Model for access patterns (how data is asked for), not entities (kinds of thing).** List the requests first. Then shape items so the busiest requests are a point read or one single-partition query. **Embed** (store inside) data that is read together, has a size limit and belongs to the parent. **Reference** (point to) data that grows without limit, is shared, or changes at its own times. Use a **`type` discriminator** (a field saying what kind of item it is). Then put several item types in one container, if they share a partition key and are read together.
2. **Use the change feed to build read models.** Every write to a container appears in its change feed (a list of changes), in order for each partition key value. A small program turns that stream into **materialised views**. These are copies of the same data, with a new shape and key for another kind of request. The default **latest version** mode gives you the current state of changed items. The **all versions and deletes** mode (GA 2026-06-02) gives you every create, replace and delete, with the previous copy of the item. But it needs **continuous backup**, and it keeps changes only for the backup period.
3. **Indexing is a cost on writes that you choose.** By default, Cosmos DB indexes every property of every item. That is easy and expensive. Leave out what you never filter or sort on. Add **composite indexes** (indexes on several properties) for your `ORDER BY` and filter-plus-sort queries.
4. **Consistency is a choice of levels, not on or off.** Consistency means how up to date a read is. Cosmos DB has five levels: **Strong, Bounded staleness, Session (the default), Consistent prefix and Eventual**. Stronger levels cost more read RUs and more delay, and limit multi-region setups. **Session** lets each client see its own writes. This works only if the **session token** goes with the user between services and regions.

By the end of this chapter, the results are much better. The "My orders" page goes from about 600 RUs and 2.4 seconds to under 10 RUs and tens of milliseconds. Catalogue writes cost half as much. The bug "where did my cart item go?" across regions is fixed without paying for Strong consistency.

## Words you need

| Word | Simple meaning |
|---|---|
| Embed | Store child data inside the parent item |
| Reference | Keep child data in its own item and point to it |
| Change feed | A list of the changes made to a container's items |
| Materialised view | A copy of data, shaped for one kind of reading |
| Projector | A program that builds and updates a view |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Indexing policy | The rules for which properties are indexed |
| Composite index | One index on two or more properties, in a fixed order |
| Replica | A copy of the data on another server |
| Region | A group of data centres in one part of the world |
| Consistency level | A promise about how old the data in a read can be |
| Session token | A value that shows how far your own writes have gone |
| ETag | A version mark that changes each time an item changes |
| Source of truth | The one place whose data is the correct one |

> 🔗 **Deep dive:** the System Design track explains the theory of consistency models, CAP and PACELC. See [The consistency spectrum](#sd-consistency/h-the-consistency-spectrum), [PACELC: the trade-off you pay every single day](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day) and [Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels). For the design pattern of read models, see [Pattern: Materialized View](#dp-cqrs-event-sourcing/h-pattern-materialized-view). This chapter explains what Cosmos DB really does, what it costs, and how to put it into production.

## The production database crisis

The flash-sale trouble was over, and the team had three quiet weeks. Then came this one.

### Month 7, Monday 09:15: "My orders" is the slowest page in the app

At 09:15, Vivek opens the mobile team's weekly report and expects praise. Instead, the first chart is a red bar, labelled "My orders". It is twice as long as anything else on the page.

Below it, a support agent has copied a shopper's message: "I paid an hour ago. Your app says I have no orders. Should I pay again?"

The partition redesign from Chapter 7 is live. The flash-sale 429s are gone, and the cart page costs about 15 RUs instead of 400. **Ashok**'s cost forecast came down. Everyone relaxed for exactly three weeks.

Then the mobile team's weekly speed report arrives. The slowest screen in the app is now **"My orders"**. Its p95 latency (95 of 100 requests are faster) is **2.4 seconds**. It costs about **600 RUs per view** (illustrative, measured from diagnostic logs).

"My orders" was still waiting. The redesign had planned a container for it, but nothing filled that container yet. **Amit**'s checkout service writes orders to **Azure SQL Database** (`dbo.Orders` and `dbo.OrderLines`). That is still the source of truth.

But a year ago, to keep read traffic away from the checkout database, the team added a job. Every night it copied orders into four Cosmos DB containers that looked like the SQL tables:

| Mirror container | Partition key | What it holds |
|---|---|---|
| `ordersMirror` | `/merchantId` | Order header |
| `orderLinesMirror` | `/merchantId` | One item per order line |
| `shipmentsMirror` | `/carrierId` | Shipment and tracking events |
| `paymentsMirror` | `/merchantId` | Payment status per order |

The app's "My orders" screen works like Vivek's old cart page. It queries `ordersMirror` by `userId`. This goes to all partitions, because the key is `merchantId`.

Then, for each order, it gets lines, shipments and payments from three more containers. A shopper with 30 orders causes more than 90 requests. The copy runs only at night, so an order placed at 10:00 does not show in "My orders" until tomorrow.

That creates **support tickets**: "I paid but my order isn't showing."

The merchant dashboard is worse. Merchant **40017** opens "today's orders". The dashboard runs a cross-partition query with `ORDER BY` on `ordersMirror`, and it times out on busy days.

### Tuesday 14:00: the write bill creeps back

**Ashok** sends a short email to you and **Vivek**: "Cosmos DB spend is up 30% on last month again. What changed?"

Vivek finds the cause in an hour. The new `catalog` container, partitioned on `/productId`, was created with the **default indexing policy**. That policy indexes every property of every item.

Product items are big. Each has an `attributes` group with up to 80 properties (driver size, impedance, fabric, wattage). It also has a long marketing `description` and a `variants` list stored inside.

The nightly price job changes prices on about two million products. Each change writes the item again and **updates every index entry** for it.

Vivek measures one price change with `RequestCharge`:

| Item | Indexing policy | RUs per price patch, illustrative |
|---|---|---|
| Typical headphone product, 6 KB | Default, all paths | about 28 |
| Same item | Opt-in, 9 queried paths | about 13 |

The default policy **more than doubles** the write cost, for properties that nobody ever filters on.

```mermaid
pie showData
  title Where a catalogue write's RUs went, default policy, illustrative
  "Base write and replication" : 44
  "Indexing the attributes bag" : 30
  "Indexing description and marketing text" : 13
  "Indexing the variants array" : 13
```

### Thursday 11:30: the cart item that vanished

ShopScale has just added a second Azure region, **Southeast Asia**, next to its main region, **Central India**. This gives faster responses to growing traffic in Singapore and Malaysia. The Cosmos DB account now copies data to both regions.

Writes still go to Central India. Reads come from the nearest region. Azure Front Door sends each shopper to the nearest copy of the app.

On Thursday, the support team passes on a group of complaints from Singapore: "I added headphones to my cart. When I opened the cart, they were not there. I refreshed and they appeared."

**Kiran** makes the problem happen again in ten minutes. The add-to-cart request goes to app pod (a running copy of the app) A in Southeast Asia, which writes the cart to Central India. The shopper's next request, "show my cart", goes to **pod B**.

That is a different process with a different `CosmosClient`. Pod B reads from the **local Southeast Asia replica**, which is a few hundred milliseconds behind. The cart it reads does not have the headphones yet.

### Thursday 15:00: the consistency debate

The review meeting gets heated.

**Amit**, the checkout backend lead, has had a hard few months. In month 2, his search query had a parameter sniffing problem (a saved query plan that did not suit other values). He wants to be certain. "Set the account to **Strong**. Then every read sees every write, everywhere. Done."

**Vivek** has read the docs. "Strong in two regions means every write waits for both regions to save it. So every add-to-cart waits for a trip between regions. And reads cost about double the RUs. Ashok will not like that."

**Kiran** worries about failures. "If the network link between regions has a bad day, what happens to writes under Strong?"

**Vikram**, the CTO, interrupts. "Checkout under 300 ms. Shoppers see their own cart. And I do not want to double the bill we just cut in half. You have one day."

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

1. **Order history was modelled as a copy of the write model.** Four containers copied the SQL tables one-to-one. So the reading side needed the same joins, without an engine that can join.
2. **The read model was out of date by design.** With a nightly copy, "I just ordered" could stay invisible for up to a day.
3. **Nothing was keyed for the reader.** Shoppers ask by user. Merchants ask by merchant and day. The copies were keyed by merchant and carrier.
4. **Indexing was left at the default** on a container with many writes and large, uneven items.
5. **Session consistency was on, but the session was not shared.** The session token stayed inside one `CosmosClient` in one pod. Shopper requests moved between pods and regions without it.
6. **Nobody had written down which data needs which promise.** People said "make it Strong" because they did not have that list.

> **Mini-challenge:** before you read on, choose a side in Thursday's debate. The shopper needs to see changes to their own cart. What is the smallest promise that gives this? And when would Strong be the right answer?
>
> <details><summary>Answer</summary>
>
> The shopper needs read-your-writes (you see what you just wrote). That is exactly Session consistency, if the session token reaches the pod that serves the next request. Strong would be right only if *other* people's reads had to see a write at once, everywhere. An example is a stock count that two regions both sell from. ShopScale keeps that kind of data in Azure SQL, not Cosmos DB.
>
> </details>

The rest of the chapter explains how things work, then the fixes. The fixes are: one `orders-view` container filled by events, a tuned indexing policy, and session tokens that travel with the shopper.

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

*The month-7 order copies: four relational tables written as JSON. "My orders" asks by `userId`, and none of them uses it as the key.*

## Storage engine and core mechanics

"Where do we start?" Vivek asks. "With the data?"

"With the questions," you say. "The data comes second."

> [!NOTE]
> Session is the default consistency level. Stronger levels can cost about double on reads.

### Modelling starts with a list of requests

**In plain English:** before you design any item, write down every question the application will ask. Note how often, and how fast it must answer. Then shape the data so that the frequent questions are cheap.

In a relational database, you model the **entities** (kinds of thing) and how they connect, and you normalise. Later, the database answers any question with joins and indexes. Cosmos DB cannot join across items, and every request has a price. So you model the **questions first**. For example, "show me my orders, newest first" is a question. "Order" is only a thing.

Think of a restaurant kitchen. A relational kitchen keeps each ingredient in its own box and builds each dish when ordered. It can make anything, but each plate needs many trips.

A NoSQL kitchen reads the menu first and prepares in advance the dishes people really order. Popular dishes come out in one trip. A dish that is not on the menu is slow or impossible, so you must know the menu.

But a restaurant changes its menu a few times a year. Product teams add new questions every sprint (short work period). So the table of requests must be kept up to date. Review it whenever a new screen or report is planned.

This is ShopScale's list of requests for the three containers, most frequent first at peak (busiest time). Every design choice below is supported by a line in this table.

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

> **Boundary check:** (where this stops being true) the table only protects the questions that are in it. Say someone adds an "orders containing product X" report and does not update the table. It will go to all partitions of a container that was never shaped for it. That is a design review problem, not a query tuning problem.

**Edge cases and exceptions:**

- **Rare but heavy questions.** A monthly merchant statement may run less often than anything in the table and still cost more than all of them together. Rank by how often **times** cost. Send heavy reports to an analytics copy.
- **Questions that need two keys.** "My orders" (by shopper) and the dashboard (by merchant) cannot both be single-partition queries on one item shape. That is the sign that you need a second view, built below.

### Embedding vs referencing

The first modelling choice for any relationship is where the child data lives. It can be **inside** the parent item (embedding). Or it can be in **its own items** that point to the parent (referencing).

**The everyday picture:** a passport and its visa stamps. The stamps are inside the passport, because you always show them together, and a passport has only so many pages. Your travel history for your whole life does not fit inside it.

The border office keeps that in its own records, linked to your passport number. But two people rarely change a passport at the same time.

That can happen to a busy cart item with lines inside. Then all writers compete for the whole item.

Embed when:

- the child data is almost always **read together with the parent** (cart lines with the cart);
- the set of children is **limited** and small (a cart has tens of lines, not thousands);
- the child data **belongs** to the parent and has no use on its own;
- the child data **changes together** with the parent, or rarely.

Reference when:

- the set of children is **unlimited** or can grow large (reviews of a popular product, events of a device that runs for years);
- the child data is **shared** by many parents (one product in millions of carts);
- the child data **changes often, on its own** (stock levels changing every second);
- the child data is read **on its own**, or page by page.

There is a middle way, and it is the most used in practice: **reference, but copy the few fields you show**. A cart line stores `productId` (the reference). It also stores `name` and `unitPrice` as they were when added (the copy).

The cart page can be shown from the cart alone. Only fresh stock and current price need a lookup. Some call this the extended reference pattern.

The cost is that copies become old. For example, the cart still says 119 dollars, but the product costs 99 since this morning. That is why the change feed exists.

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

*The embed or reference decision. "Reference in the same logical partition" means one single-partition query can get the related items.*

For ShopScale:

| Relationship | Decision | Why |
|---|---|---|
| Cart → lines | **Embed** | Always read together, limited (at most 100 lines), owned by the cart |
| Cart line → product | **Reference plus copy** name and price at add time | Millions of carts share products, and products change on their own |
| Product → variants | **Embed** | Read together on every product page, limited (tens) |
| Product → reviews | **Reference**, same logical partition (`productId`) | No limit for popular products, shown in pages, but always asked for by product |
| Product → review summary | **Embed** (average and count) | Shown on every product page. The change feed updates it from review items. |
| Product → stock | **Embed a stock band** ("in stock", "low", "out") | Azure SQL `dbo.Inventory` owns the exact stock. The page needs only the band. |
| Order → lines, payment, shipment status | **Embed** in the order view item | Read together on "My orders" and order detail, limited per order |

#### Worked example: what the 100-line cap protects

Vivek measured carts, with illustrative line sizes of about 250 bytes each:

| Cart | Item size | RUs per add-to-cart, illustrative | Notes |
|---|---|---|---|
| 3 lines (the median) | about 1.5 KB | about 7 | The common case |
| 40 lines (a busy gift shopper) | about 11 KB | about 18 | Still fine |
| 100 lines (the cap) | about 26 KB | about 35 | Rare; the cap keeps it bounded |
| No cap: a cart made by a reseller's bot (automatic program), 4,000 lines | about 1 MB | hundreds | Every add writes the whole megabyte again |

Each add writes and indexes the **whole** item again. So the cost grows with the size of the cart, not the size of the change. The cap (limit) gives a known worst case. The bot gets a polite "cart full" message instead of a slow, expensive cart.

> **Watch out!** Embedding has a limit. Every item has a maximum size (check the current docs for today's limit). Every write saves the whole item and indexes it again. A list that grows forever, such as "all events for this device" or "all reviews for this product", will make every write slow and expensive. Then writes will fail. If you cannot give a number for the maximum list length, do not embed it.

> **Boundary check:** embedding makes reads cheap, but every write is for the whole item. Two writers who change different lines of the same cart still conflict on one item's ETag. So embedding suits data with one writer at a time (one shopper, one order). If many writers change data at the same time, use references.

**Edge cases and exceptions:**

- **Copied fields become old, and that is planned.** A cart line's `unitPrice` is the price when it was added. Checkout must take the price again from `catalog` and show any change before payment. The copy is for display, never for charging money.
- **Deleting the referenced item.** If product p-hp900 is withdrawn, carts still hold its copy. Decide whether the change feed removes those lines or marks them unavailable, and test it.
- **Changing from embed to reference later** means moving the data of every existing item. Add a version number for the item shape (`schemaVersion`) from the first day. Then readers can handle both shapes during the move.

> **Mini-challenge:** parcel tracking events need a place in `orders-view`. The events are label printed, collected, in transit, out for delivery, delivered, and any delays. Should you embed them all in the `userOrder` item?
>
> <details><summary>Answer</summary>
>
> Embed the **latest** status and time, which "My orders" shows. Keep the full event list as separate items under the same `pk`, shown in pages on the order detail page. The carrier (delivery company) writes these events at its own times. A delayed parcel can have a long list. So they fail the "limited" test and the "changes with the parent" test.
>
> </details>

### Single-container polymorphic modelling

In Chapter 7, twelve containers became three. That works only because one container can hold **several kinds of item**. Cosmos DB does not care that two items have different shapes.

It indexes any JSON that arrives. You tell the kinds apart with a **`type` discriminator** property. Give items that are read together the **same partition key value**.

Think of a shopper's folder in a filing cabinet. The folder (the logical partition) holds a cart form, a session paper and a list of saved items. They are different forms, but all about the same person. So they are in the same folder, and you take them out together.

But a paper folder does not care how many forms it holds. A logical partition has the same limit of 20 GB and 10,000 RU/s, whatever types you put in it. So every type you add shares that budget. For example, a shopper's sessions and the shopper's cart use up the same 20 GB.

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

*Three item types, one logical partition per shop front and shopper. Request 4 (session) and request 2 (cart) are both point reads with fixed `id` values. "Everything for this shopper" is one single-partition query.*

The benefits of polymorphic (mixed type) containers:

- **Related items share a partition.** So one single-partition query returns all of them. A `TransactionalBatch` can change them **atomically** (all or nothing), for example when moving a saved item into the cart.
- **Fewer containers means shared throughput.** Session lookups and cart writes peak at the same time. They share one autoscale budget instead of each keeping its own peak.
- **One change feed** carries every change for the shopper, in order.

The costs:

- **The indexing policy is per container.** So it must cover what all the types need for queries. Choose the indexed properties carefully.
- **TTL (time to live) is per item**, which suits this case well. Sessions expire in a day, carts in 30 days, saved items never.
- **Queries must always filter by `type`**, unless they really want every kind. In code review, treat a missing `type` filter like a missing `WHERE` clause.
- **Turning JSON into objects needs care.** Read the `type` first, then create the right class. The scripts section shows a small pattern for this.

> **Aha!** Single-container design is the NoSQL form of "store together what is read together". It is not about saving money on containers. It is about making the busiest request use only one logical partition.

#### Worked example: the shopper's partition, read and changed

For shopper u-81233 in the main marketplace, the `carts` partition holds a cart (3 lines), a session and 4 saved items. The charges are illustrative:

| Request | How | RUs, illustrative |
|---|---|---|
| Every page: session | Point read, `id = "session"` | about 1 |
| Cart page | Point read, `id = "cart"` | about 2 |
| Sign-in: everything for this shopper | One query with `type IN (...)`, one partition | about 4 |
| Move a saved item into the cart | `TransactionalBatch`: replace cart, delete saved item | about 12 |

Before the redesign, the same four requests used four containers. The move was two separate writes, and one could fail. Then the headphones were both saved and in the cart.

> **Boundary check:** one container helps only when the types share a partition key **and** are read or changed together. Do not put unrelated types in one container just to have fewer containers. You get a confused indexing policy, and one throughput budget for work that peaks at different times.

**Edge cases and exceptions:**

- **A new type goes live before old readers know it.** Old code that reads every item as a `Cart` crashes on the first `wishlistShare` item. Ignore unknown types (the `default` branch in script 2), and update readers before writers.
- **A query that forgets `type`** sends sessions to the cart reader code. Put the `type` filter in a shared query helper. Do not depend on each developer to remember it.

> **Interview tip:** an interviewer may ask "how many containers should a Cosmos DB app have?" The answer is not a number. Say: "one for each group of items that share a partition key, a throughput pattern and an indexing need". ShopScale's three containers differ in all three.

### The change feed: a container's own event log

**In plain English:** each time an item is written, Cosmos DB records it in a stream. Other programs can read the stream later, each at its own speed, to keep their own copies up to date.

Every Cosmos DB container keeps a **change feed**: a lasting, ordered record of changes to its items. You do not turn it on; it is already there. Each reader goes at its own speed and remembers its own position. So many independent readers can read the same feed without disturbing each other.

Think of the paper roll in an old shop till. Every sale is printed in order as it happens. The shop assistant serves customers. Later, the accountant reads the roll at their own speed, and so does the stock clerk. Neither slows the till down, and each keeps their own mark on the roll.

But a till roll prints every sale. The default change feed mode is more like a photo taken each time the accountant looks. An item that changed three times in between may show only its latest state. A cancelled sale (a delete) does not show at all.

The promises that matter:

- **Order is kept for each partition key value.** Changes to items with the same partition key value appear in the order they were made. There is **no single order** across different partition key values. For example, two shoppers pay one after the other. A reader may see the second payment first.
- **At-least-once delivery** with the change feed processor. A reader may crash after handling a batch but before saving its position. Then it gets that batch again. **Every handler must be idempotent.**
- **Reading costs RUs.** Reading the change feed uses the container's throughput, like any read. A heavy reader competes with shoppers. Mark it low priority where you can.
- **It records changes to items, not reasons.** It shows that an order item now has `status: "shipped"`, not *why*. If you need business events, publish them on purpose (the outbox, below).

#### Two modes

**Rahul:** "So the feed tells me everything that happened?"

**You:** "Only if you ask for that mode. Normally, it tells you how the item looks now. And a deleted item says nothing."

| | **Latest version** (default) | **All versions and deletes** |
|---|---|---|
| What you get | The current version of each changed item | Every create, replace and delete, with extra details and (where available) the previous copy of the item |
| Changes in between | May be merged: if an item changes three times between reads, you may see only the last version | Every version is delivered |
| Deletes | **Not captured**. As a workaround, mark items as deleted (soft delete) and add TTL | Captured as delete operations, including TTL expiry |
| Start point | From the beginning, from a point in time, or from now | From now, or from a saved position. History is limited to the backup period. |
| How long changes are kept | As long as the item exists | Only within the **continuous backup** period |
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

*The same four changes seen by the two modes. Latest version gives snapshots (the state at one moment). All versions and deletes gives a full history.*

When to use each:

- **Latest version** for materialised views, caches and search indexes that need only "what is true now", where you can use soft deletes. It is simpler and does not depend on backup.
- **All versions and deletes** when you need the states in between or the deletes. Examples: price history for legal rules, sending real deletes to a search index, audit records, and exact copies in another database.

ShopScale uses both. The `carts` and `orders-view` feeds use latest version. The `catalog` feed uses all versions and deletes, for two reasons.

ShopScale must keep a record of every price a product was shown at (consumer protection rules in some markets require it). And withdrawn products must leave the search index at once, not stay until a nightly rebuild.

> **Watch out!** All versions and deletes can read only what is inside the **continuous backup** period. If a reader is down longer than that, the history it missed is gone from the feed. Set an alert on reader lag (how far behind it is) well inside that period. Keep a way to rebuild the view from the current data in the container.

> **Boundary check:** the change feed tells you **that** an item changed, in order for each key value. It does not tell you why. It does not order changes across key values. In latest version mode, it does not tell you about deletes. If you need any of these three, get them from somewhere else.

#### The change feed processor

You can read the change feed yourself (the **pull model**). But most production readers use the **change feed processor** built into the .NET SDK v3. It does the hard parts:

- It saves its **position for each partition key range** in a separate **lease container**. A lease is a record that says which instance is working on which range.
- It **shares the leases** among all running instances. So adding instances spreads the work. If an instance crashes, others take over its leases.
- It **follows partition splits**: when a physical partition splits, its lease splits too.
- It calls your handler (your code) with groups of changes. It saves the position after your handler finishes without error.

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

*The change feed processor shares work through leases and continues from checkpoints (saved positions). "May see a batch again" is why handlers must be idempotent.*

**Edge cases and exceptions:**

- **A bad batch blocks its range.** Say the handler throws an error every time for one bad item (a poison batch). The processor retries that batch forever, and the lease never moves. Every later change in that range waits. Catch errors per item, put the bad item in a dead-letter store (a place for failed items), and let the batch finish.
- **Changing the processor name starts from zero.** Leases are stored under the processor name. Rename it, and the new processor has no saved positions (it starts from now, or from the beginning, depending on settings). Treat the name like part of your database design.
- **The lease container is part of the system.** If you delete or re-create it, every projector loses its place. Give it a small throughput of its own and include it in IaC (infrastructure as code).

> **Mini-challenge:** Kiran's dashboard shows that the merchant projector's lag keeps growing on one lease. The other leases are at zero. The instances are healthy and CPU use is low. What do you suspect first?
>
> <details><summary>Answer</summary>
>
> A poison batch on that range. One item makes the handler throw an error, so the batch is retried forever and the saved position never moves. Other ranges are fine because each lease moves on its own. Find the item in the processor's error logs. Fix it or move it to the dead-letter store. Then change the handler so that one bad item cannot block a range again.
>
> </details>

### Materialised views with the change feed

A **materialised view** is a copy of data with a new shape and key, made for one reader. The source keeps the shape that is good for writing. The view takes the shape of the question. In Cosmos DB, the change feed carries changes from one to the other.

**The everyday picture:** an airport departures board. Each airline has its own timetable and changes it in its own system. The board is a copy, shaped for one question: "what leaves from here in the next hour?" It updates a few seconds after each change.

Nobody books a flight on the board. If the board shows a wrong gate, a spoken message can fix it. But a wrong view is fixed by rebuilding it from the source, never by editing the copy by hand.

**Ashok:** "The order is already in Azure SQL. Now you want to store it two more times?"

**You:** "Yes, once for the shopper and once for the merchant. In return, 'My orders' costs under 10 RUs. Today it's about 600."

ShopScale's order history needs two views of the same orders:

- **Shoppers** ask "my orders, newest first" (request 5) and "this order" (request 6). Key by shopper.
- **Merchants** ask "my orders today, by status" (request 7). Key by merchant and day.

The source of truth for orders stays in **Azure SQL Database**, because checkout needs relational transactions across `dbo.Orders`, `dbo.OrderLines` and `dbo.Inventory`. So the data moves in two steps:

1. **SQL to Cosmos DB.** Amit's checkout service writes the order and an **outbox** row (a message waiting to be sent) in the same SQL transaction. A relay (a small sender program) publishes `OrderPlaced`, `PaymentCaptured`, `OrderShipped` and similar events to a Service Bus topic. A projector reads them and upserts (creates or replaces) one **`userOrder`** item per order in `orders-view`. This replaces the nightly copy, so "My orders" is behind by seconds, not a day.
2. **Cosmos DB to Cosmos DB.** A second projector reads the **`orders-view` change feed**. It upserts a **`merchantOrder`** item in the same container, keyed by merchant and day.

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

*The `orders-view` pipeline. Azure SQL stays the source of truth. Cosmos DB holds two shapes of each order, made for fast reading, a few seconds behind.*

> **Why Cosmos DB for "My orders", and not Redis?** Redis would answer fast too. But this view holds the whole order history, and Redis is paid by its size, all day. Redis also says yes first and copies later, so the last seconds can be lost. Cosmos DB saves each write with several copies. **I'd change when** the screen needs only the newest orders for an hour, and a lost copy does no harm. [Duel in detail](#why-redis/h-redis-or-cosmos-db)

> 🔗 **Deep dive:** the Messaging track teaches the outbox and its relay in full: [The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write) and [6. Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay). For the wider read model pattern, see [CQRS, explained simply](#services-data/h-cqrs-explained-simply) in the Services track.

These rules keep views correct:

- **Idempotent upserts.** Every item in a view carries the **version** of its source. For orders, this is a `version` number that only goes up, from SQL's `rowversion` or an event sequence number. The projector writes only if the incoming version is newer. It checks this with a replace that needs a matching ETag, or with a version check. So handling a batch again changes nothing.
- **Handle events in the wrong order.** Service Bus does not guarantee order across sessions, and the change feed keeps order only within one partition key value. The version check handles an old event that arrives after a newer one.
- **Can be rebuilt.** You can throw a view away. Keep a tested way to rebuild it from the source: replay events, or load all data again from SQL. If a bug damages the view, rebuild it. Do not fix items by hand.
- **Measure the lag.** Set an alert when the projector is more than, say, 30 seconds behind (illustrative). The change feed processor has an **estimator** (a lag measuring tool) for exactly this.
- **Honest screen.** For a few seconds after "order placed", the view does not show the order yet. In that time, the app shows the order from the checkout response it already has. Do not make shoppers wait for the view to see their own order.

The merchant view's key is `m:40017:2026-11-27`: merchant plus day. Is that key hot? Calculate it.

Take merchant 40017's biggest day, with about 200,000 orders. Each order gets perhaps four writes in the view (placed, paid, shipped, delivered), at about 10 RUs each. That is about 8 million RUs in the day.

It is roughly 90 RU/s on average, and a few hundred RU/s in the sale hour. This is far below a logical partition's 10,000 RU/s. One day of orders for one merchant is also far below 20 GB.

No bucket is needed. If a merchant ever got close to those numbers, you would add an hour or a bucket to the key.

#### Worked example: one order's journey into two views

Order o-7741203 is placed at 19:44:02 UTC on 5 June (illustrative times):

| Time | Event | `userOrder` (pk `u:u-81233`) | `merchantOrder` (pk `m:40017:2026-06-05`) |
|---|---|---|---|
| 19:44:02.0 | Checkout commits order and outbox row in Azure SQL | | |
| 19:44:02.4 | Relay publishes `OrderPlaced`, version 1 | Created, `placed`, version 1 | |
| 19:44:03.1 | Projector 2 reads the change feed | | Created, `placed`, sourceVersion 1 |
| 19:44:09.8 | `PaymentCaptured`, version 2 | Replaced, `paid`, version 2 | |
| 19:44:10.5 | Projector 2 again | | Replaced, `paid`, sourceVersion 2 |
| 19:44:11.0 | A Service Bus redelivery of `OrderPlaced`, version 1 | Ignored: version 1 is not newer than 2 | |

The shopper saw the order at once anyway, from the checkout response. The merchant saw it about a second later. The event that was sent twice changed nothing. This is why events carry versions.

> **Boundary check:** a view is eventually consistent (it catches up after a short time) with its source, by design. Never use it to decide something that needs the current truth. Refunds, stock checks and payment state are read from Azure SQL. The view only shows them.

**Edge cases and exceptions:**

- **The backfill races the live projector.** A backfill (loading old data) may read from SQL at 19:00 and write after a live event from 19:05. Then it replaces new data with old data. The version check protects you only if the backfill writes through the same checked code. It is the same problem as [the backfill race](#db-schema-migrations/h-the-backfill-race-you-must-design-out).
- **"Today" depends on whose clock.** `m:40017:2026-06-05` uses the UTC day. But for a merchant in India, the day starts at 18:30 UTC the night before. Either key by the merchant's local day (stored on the merchant), or query two UTC days and filter.
- **Rebuilding costs RUs.** A full rebuild of `orders-view` writes every order again. Run it at low priority, into a new container if you can. Move readers to it when it has caught up.

> **Mini-challenge:** an order is cancelled in Azure SQL. The `userOrder` shows `cancelled`, but the merchant dashboard still shows it as `paid`. Projector 2's lag is zero. What is the most likely bug?
>
> <details><summary>Answer</summary>
>
> Projector 2 builds `merchantOrder` from the `userOrder` change. Zero lag means it saw the change, but wrote old data or nothing. The usual cause is the type filter, or a status mapping that does not know `cancelled`. Another cause is a `sourceVersion` check that rejects the update because versions were compared as text ("10" sorts before "9"). Check the handler's mapping and comparison, then run that order again.
>
> </details>

### Indexing: how it works and what it costs

**In plain English:** by default, Cosmos DB indexes every property of every item, so any filter works. You pay for this on every write. If you tell it to index only what you query, writes get cheaper, and the reads you care about do not get slower. For example, nobody looks for headphones with a sentence from the marketing text.

Cosmos DB is **schema-agnostic** (it needs no fixed structure). You never declare columns, but you can query every property by default. To do this, it sees each item as a tree of JSON paths.

It keeps an **inverted index**: a list from paths and values to the items that have them. The design comes from the 2015 VLDB paper on DocumentDB, the older form of Cosmos DB. The current engine may differ in detail.

Think of the index at the back of a textbook. A book that indexes every word is easy to search but takes very long to update when a page changes. A book that indexes the 200 words readers really look up is almost as useful and much cheaper to keep up to date.

But a textbook is printed once. A Cosmos DB item may be written again every night, and each time its index entries are updated again. So the cost of too much indexing repeats forever.

The parts of an indexing policy:

| Setting | What it does | ShopScale use |
|---|---|---|
| `indexingMode` | `consistent` (index updated with each write) or `none` (no index; point reads only) | `consistent` on all three containers |
| `includedPaths` | Paths to index. `/*` means everything | Opt-in list of queried paths |
| `excludedPaths` | Paths not to index. An exclusion wins over a wider inclusion. | `/*` excluded on `catalog` and `carts`; `/"_etag"/?` is excluded by default |
| **Range index** | The default index type for included paths. It serves equals, ranges, `ORDER BY` on one property, `JOIN` and text functions. | Every included path |
| **Composite index** | An index on several properties in a given order and direction | Filter plus sort, and `ORDER BY` on several properties |
| Spatial, vector, full-text | Special indexes for those kinds of query | Not used here. The Azure AI Playbook covers vector search in [Giving AI your data (RAG)](#azure-rag-search). |

Two rules guide tuning:

1. **Every included path adds cost to every write.** On big items, updating the index is a large part of the write RUs. Leaving out paths you never filter or sort on lowers the write cost, sometimes by half, as the pie chart in the crisis showed.
2. **Queries on left-out paths still work, but they scan** (read items one by one). The query must load and check items instead of using the index, which costs more RUs. That is fine for a rare admin query in one partition. It is very bad on a busy request. Use **index metrics** to check which paths a query used.

#### Worked example: the re-pricing night in numbers

This uses Vivek's measured charges and an illustrative four-hour window for the nightly job:

| | Default policy | Opt-in policy |
|---|---|---|
| RUs per price patch | about 28 | about 13 |
| Patches per night | 2 million | 2 million |
| RUs per night | about 56 million | about 26 million |
| RU/s needed to finish in 4 hours (14,400 seconds) | about 3,900 | about 1,800 |

The opt-in (choose what to include) policy saves about 2,100 RU/s for four hours every night. Shopper writes also got cheaper, and that is extra. Nothing a shopper does got slower, because none of their queries filtered on the attributes.

> **Boundary check:** leaving out a path does not make queries on it fail. It makes them scan, and scans in a large partition are expensive. Opt-in indexing is safe only when you know the list of queries. That is why the table of requests comes first.

**Edge cases and exceptions:**

- **`id` and `_ts` are always indexed** in consistent mode, even when `/*` is excluded. An `ORDER BY c._ts` keeps working after you make the policy smaller.
- **Lists index every element.** Including `/variants/[]/colour/?` adds one index entry per variant. You want that for "products available in white". It is also why the `variants` part of the pie chart was so large.
- **Wildcards hide new properties.** An include like `/attributes/*` also indexes every new attribute that a merchant creates, without telling you. Include only the attributes you filter on.

#### Composite indexes

A **composite index** indexes a group of properties in a fixed order and direction. It is like a phone book sorted by surname, then first name.

You need one when:

- **`ORDER BY` names two or more properties.** Without a matching composite index, such a query fails. It does not just run slowly.
- **A query filters on one property and sorts by another**, for example `WHERE c.type = 'userOrder' ORDER BY c.placedAt DESC`. A composite index on `(type ASC, placedAt DESC)` serves the filter and the sort together. This is much cheaper than a separate range index on each.
- **A query filters on several properties**, especially equals plus a range. Put the equals properties first and the range property last.

The order and direction must match the query, or be its exact opposite. `(a ASC, b DESC)` serves `ORDER BY a ASC, b DESC` and `ORDER BY a DESC, b ASC`, but not `ORDER BY a ASC, b ASC`.

> **Boundary check:** a composite index serves only the property order it was built with. Every new mix of sort and filter on a busy request needs a new composite index. Each one adds write cost. So keep the list short, and link each one to a named query.

#### Changing the policy is online, and it costs RUs

You can change an indexing policy on a live container. Cosmos DB rebuilds the index in the background (an **index transformation**), using spare RUs. While it runs:

- writes keep working;
- queries on **newly added** paths may return incomplete results until it finishes;
- queries on **removed** paths may stop using the index at once.

So add new indexes **before** the code that needs them goes live. Remove old ones **after** the code that used them is gone. This is expand and contract again (add first, remove later), as in [Chapter 9](#db-schema-migrations). You can watch the progress of the index transformation; the scripts section shows how.

**Edge cases and exceptions:**

- **Several changes at once** make progress hard to follow. Check the current docs for what happens to a change that is still running. Make one change, wait for 100%, then make the next.
- **Rebuilds use spare RUs.** On a container near its limit, the rebuild is very slow. Plan big changes for quiet hours, or raise throughput during the rebuild.

This is a short form of ShopScale's tuned policies (full JSON is in the scripts section):

- **`catalog`**: exclude `/*`; include `/type`, `/merchantId`, `/categoryId`, `/brand`, `/price/amount`, `/stockBand`, `/status`, `/createdAt`, `/rating/average`; composite indexes for reviews newest first and for the merchant's product list.
- **`carts`**: exclude `/*`; include only `/type`, `/status` and `/updatedAt`. Almost every request is a point read, so indexing `lines` was only cost.
- **`orders-view`**: exclude `/*`; include `/type`, `/status`, `/placedAt`; composite `(type ASC, placedAt DESC)` and `(type ASC, status ASC, placedAt DESC)`.

> **Mini-challenge:** the merchant dashboard runs `SELECT * FROM c WHERE c.pk = @pk AND c.type = 'merchantOrder' AND c.status = 'paid' ORDER BY c.placedAt DESC`. Which composite index serves it best? Does the partition key need to be in it?
>
> <details><summary>Answer</summary>
>
> `(type ASC, status ASC, placedAt DESC)`: the equals filters first, then the sort property in the query's direction. The partition key does not need to be in the index, because `pk` already sends the query to one logical partition. Adding `pk` would not harm the read, but every extra indexed property costs a little on each write.
>
> </details>

### Consistency levels in depth

**In plain English:** data is copied to several servers and regions. A read may reach a copy that is not up to date yet. The consistency level is the promise about how old that copy may be. Stronger promises cost more time and RUs. For example, you add headphones, and the nearest copy is 200 milliseconds behind. If you ask that copy, your cart is still empty.

Every Cosmos DB physical partition is a replica set (a group of copies). A multi-region account copies each partition to every region. The **consistency level** decides what a read may return while copying is still going on.

You set a default on the account. A single request can ask for a **weaker** level, never a stronger one.

Think of a company noticeboard that is copied to several branch offices. **Strong** means nobody may read the board until every branch has the new notice. **Eventual** means each branch puts it up when the delivery arrives, so you might read an older board.

The levels in between are promises about *which* older boards you may see.

But on a real noticeboard, everyone in one branch sees the same board. Under Session consistency, two people in the same branch can correctly see different boards. The one who added the notice sees it. The other may not see it yet.

From strongest to weakest:

| Level | What a reader is promised | Read RU cost, compared | Write delay in multi-region | Notes |
|---|---|---|---|---|
| **Strong** | Linearisable (acts like one single copy): every read sees the latest saved write, everywhere | About 2× the weaker levels (documented; check the current docs) | Includes the trip to other regions and back, because writes are saved across regions | Not available with multi-region writes. See the current docs for rules on distance between regions. |
| **Bounded staleness** (limited age) | Reads are behind writes by at most K versions or T time, and stay in order | About 2×, like Strong | Saved locally. Writes slow down if copying falls too far behind. | You choose K and T, above the documented minimums |
| **Session** (default) | Within one session: you see your own writes, reads do not go back, your writes stay in order, consistent prefix | 1× | Saved locally | The promise applies to whoever holds the **session token** |
| **Consistent prefix** | You never see writes in the wrong order, but may see an older state | 1× | Saved locally | Writes made together in a transaction appear together |
| **Eventual** | All copies become the same in the end. Reads may go back to older data. | 1×, the cheapest | Saved locally | Fine for counts, likes, feeds that are not critical |

**Vivek:** "Eventual is the cheapest. Why don't we take it for everything?"

**You:** "Because a read may go back in time. For a review count, nobody notices. But a cart that is full, then empty, then full again?"

Why do Strong and Bounded staleness reads cost about double? To promise fresh data, a read must ask more than one replica (a quorum, meaning enough copies to be sure). The weaker levels read from one replica. Check the current docs for the exact method and price in your setup.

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

*Session is in the "best value" area. Each user gets the promise they notice (seeing their own writes), at the lower cost.*

#### What Strong would really have cost ShopScale

Amit's idea was reasonable, so take it seriously and calculate its price:

- **Write delay.** With Central India and Southeast Asia both in the account, every add-to-cart would wait for both regions. That is a trip between regions and back: tens of milliseconds at best (illustrative; measure yours). It is added to every cart write, inside a 300 ms checkout budget that already includes Azure SQL.
- **Read cost.** Cart and session reads are the most frequent requests in the system. Doubling their RUs would lose a good part of Chapter 7's saving.
- **Availability** (staying usable). Under Strong, a write needs the other region. If the link gets bad, writes slow down or fail instead of finishing locally. Check the current docs for exactly what happens when a region is down.
- **Future choices.** Strong means the account cannot use multi-region writes.

The strongest reason: Strong solves a bigger problem than ShopScale had. The shopper does not need to see *everyone's* latest writes everywhere. They need to see **their own**. That is exactly the Session promise.

> **Boundary check:** no Cosmos DB consistency level makes two separate items, or two containers, change together. Consistency is about how copies of a write are seen. Changing several items together needs `TransactionalBatch` inside one logical partition, and nothing goes further than that.

**Edge cases and exceptions:**

- **Per-request settings can only be weaker.** A request on a Session account can ask for Eventual, never for Strong. If one kind of work really needs Strong, it needs an account set to Strong.
- **Bounded staleness limits lag, not order.** It limits how far behind a read can be (K versions or T time). When copying falls behind that limit, writes are slowed. If you pick a very small limit to "almost get Strong", you move the cost from reads to writes.
- **Session is per token, not per person.** One shopper with a phone and a laptop has two tokens. The laptop may not see the phone's new item for a moment. That is correct behaviour, and a refresh should feel natural in the screen.

#### Session tokens: why Session broke, and how to carry it

Session consistency works with a **session token**. Every write response carries a token. It says roughly "this write is at position N in the log of partition key range R".

The SDK keeps the latest token for each partition range inside the **`CosmosClient` instance** and sends it with later reads. A replica that has not reached that position will not answer with older data. The SDK waits or tries another place (check the current docs for the exact retry behaviour across regions).

The promise applies to whoever shows the token. In ShopScale's bug, the add-to-cart used the client in **pod A**, and the read used the client in **pod B**. Pod B had never seen the token. So its read acted like Consistent prefix, served by a local replica that was behind.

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

*The fix: the session token travels with the shopper in a cookie. So any pod in any region can show shoppers their own writes. Before the fix, pod B read without a token and got the old cart.*

How ShopScale passes the token along:

1. After any Cosmos DB write, the cart API reads the session token from the response (`response.Headers.Session`). It returns it to the client in a cookie or response header, for the cart container only.
2. On every later request, the API takes the token from the cookie and passes it to reads through `ItemRequestOptions.SessionToken` (or `QueryRequestOptions.SessionToken`).
3. Services that call each other send it on in an HTTP header (ShopScale uses `x-shopscale-cosmos-session`). So the checkout service sees the cart that the shopper just changed.
4. Tokens are per partition range, and a token text can be long. Keep tokens only for the containers that need read-your-writes. Treat them as opaque (do not read or change the content).

Two extra steps make it stronger:

- **Stay in one region.** Azure Front Door keeps a shopper on the same regional copy of the app while it is healthy. This means fewer jumps between regions. It improves speed, but the promise comes from the token.
- **Use the write response.** After add-to-cart, the API returns the updated cart in the response. The next page is shown from that. So most of the time, no replica is read at all right after the write.

> **Why Front Door, and not Traffic Manager?** The app runs in Central India and Southeast Asia. Traffic Manager only answers DNS, and then the phone talks directly to one region. If that region fails, the switch can take about 3 minutes with default checks and a TTL of 60 seconds. With Front Door, the shopper stays connected to the edge, and the edge changes the region. **I'd change when** the traffic isn't HTTP. [Duel in detail](#why-network/h-front-door-or-traffic-manager)

> **Boundary check:** the token makes the reader wait for **this client's** writes. It cannot make a slow replica faster. If copying to Southeast Asia is minutes behind during a regional problem, reads with tokens wait or move to another region. Then the 300 ms budget is at risk. Watch the session-not-available count in script 11.

**Edge cases and exceptions:**

- **Tokens are per container.** A token from `carts` means nothing to `orders-view`. Keep one for each container that needs read-your-writes, not one per shopper.
- **Cookies have size limits.** A token lists positions per partition key range, and grows as a container splits. Use the cookie only for containers that need it. If it would be too large, just return the result of the write.
- **A service that drops the header** makes the next read weaker without any error. Add the header forwarding to the shared HTTP client handler, not to each call.

> **Mini-challenge:** after the fix, the Singapore complaints stop. But checkout sometimes shows a cart without the last item added. The cart API returns the cookie correctly. Where is the token being lost?
>
> <details><summary>Answer</summary>
>
> Between services. The browser sends the cookie to the cart API, but checkout reads the cart from the server side. Checkout may not send `x-shopscale-cosmos-session` to the cart service, or may read Cosmos DB directly without the token. Then its read can use any replica. Send the header on in the shared HTTP client, and make checkout read again with the token.
>
> </details>

> **Aha!** "Session consistency" means "consistency for whoever holds the session token", not "consistency for the user". In an app that keeps no state on the server, with many pods and regions, the token is part of the user's state. Treat it that way.

> 🔗 **Deep dive:** the System Design track describes the same pattern for servers that keep no state: [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers). For optimistic concurrency (check for changes at write time) with ETags, see [Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates).

#### Multi-region writes and conflicts

So far, ShopScale has one **write region** and one **read region**. Every write from Singapore goes to Central India. The next question in the review is: why not let Southeast Asia accept writes too? That is called **multi-region writes** (sometimes multi-master).

**The everyday picture:** two branch offices that can both change the same shared diary. Each branch is fast because it never waits for the other. But when they exchange pages, two people may have booked the same 3 p.m. time, and someone must decide who keeps it.

But a person can phone the other branch. Cosmos DB settles the clash by a rule fixed when the container was created, without asking anyone.

What you get:

- **Fast local writes** in every region.
- **Writes keep working** when a region fails, without waiting for a failover (switch to another region).

What you must handle:

- **Conflicts.** Two regions can accept writes to the same item at almost the same time. When the copies meet, one must win, or they must be merged.
- **No Strong consistency.** Strong is not offered with multi-region writes.
- **Cost.** You pay for write throughput in every write region. Check the current price docs.

Cosmos DB settles conflicts with a **conflict resolution policy**, set on the container when it is created:

- **Last writer wins (LWW)**, the default: the version with the highest value of a number property wins. By default that is the system time stamp `_ts`. You can choose your own number property, such as a version counter.
- **Custom**: a merge stored procedure (code in the database) that you write runs when there is a conflict. If there is none, or it fails, the conflicts go to the **conflicts feed** for your application to settle.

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

*For a cart with lines inside, last writer wins silently loses one of two adds made at the same time. That is the real cost of multi-region writes for this model.*

For carts, LWW is dangerous. A shopper may add items from a phone and a laptop at the same moment, through different regions. One item would be lost.

One choice is a custom merge procedure. The other is to store lines as separate items. Then the two adds are different items and do not conflict, but the cart is no longer one point read.

ShopScale's decision for now: **keep one write region**. The extra write delay from Singapore to Central India fits inside the 300 ms budget. The model stays simple, and Session consistency with token passing fixes the bug.

The decision record says when to think again: if a third region much farther away is added, or if write delay becomes the main complaint.

> **Boundary check:** multi-region writes gives fast local writes and keeps writes working. It does not make changes at the same time safe. It makes them **possible**, and your conflict policy decides what is lost.

**Edge cases and exceptions:**

- **`_ts` is weak for deciding a winner.** Two writes in the same second have the same `_ts`. If "last" must mean something, use a version number that you increase, as script 10 shows.
- **Delete against update.** One region deletes a saved item while another changes it. Decide before whether the delete wins. Under LWW, the answer depends on time stamps, not on what the user wanted.
- **Custom merge procedures must be deterministic** (same input, same result) and fast, because they run during copying. A procedure that reads other items or the clock can settle the same conflict differently in different regions.

> 🔗 **Deep dive:** for multi-region active-active design (all regions take writes) and conflict handling, see the Services track's [Q45. Design multi-region active-active for SwiftBite. How do you resolve write conflicts?](#services-interview-principal/h-q45-design-multi-region-active-active-for-swiftbite-how-do-you-resolve-write-conflicts). For failover and BCDR (business continuity and disaster recovery) choices for data, see [Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).

#### Choosing the level per workload

The account default is **Session**. A request can ask for a weaker level. This is ShopScale's map:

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

*The rule: choose the weakest level whose strange effects no user would notice or suffer from. Money and stock never depended on Cosmos DB consistency. They live in the relational databases.*

> **Interview tip:** you may be asked "which consistency level would you choose?" Do not name one level. Answer with a list of data and the problem each one can accept. Then say which data should not be in an eventually copied database at all.

> **Mini-challenge:** the merchant dashboard reads at Consistent prefix. A merchant refreshes twice in one second, and the two reads go to replicas at different positions. Could the second refresh show **fewer** paid orders than the first? Would Session stop this?
>
> <details><summary>Answer</summary>
>
> Yes. Consistent prefix promises that you never see writes in the wrong order. It does not promise that a second read never goes back. The second replica can simply be more behind. Session would stop it for the same client (monotonic reads: reads never go back), if the dashboard passes its token between refreshes. For a dashboard, the cheap fix is to pass the token, not to raise the level.
>
> </details>

### The redesigned containers

This puts partitioning (Chapter 7) and modelling (this chapter) together:

| Container | Key | Item types | Indexing | Change feed | Consistency |
|---|---|---|---|---|---|
| `catalog` | `/productId` | `product` (variants, price, stock band and review summary inside), `review` | Opt-in, 9 paths, 2 composites | All versions and deletes, for price history and search updates | Session; review summaries read as Eventual |
| `carts` | `/tenantId`, then `/userId` | `cart` (lines inside), `session`, `savedItem` | Opt-in, 3 paths | Latest version, for reports on abandoned carts | Session, token in a cookie |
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

*The three containers and how their items are linked. Links across containers are kept by copies and views, never by joins at read time.*

**Amit:** "Next month, I need all orders with product X. Can I just join that in my code?"

**You:** "No client-side joins across containers. That is where month 6 started. If a question fits one container's key, add a query. If not, add a view."

**Amit:** "And how do I know if it fits?"

**You:** "Look in the table of requests. This design is right for ShopScale's table in month 7, not for every question that comes later."

## Boundaries, trade-offs and anti-patterns

Every method in this chapter makes one thing cheaper and another thing harder.

### When to use it

"So we do all of this everywhere now?" Vivek asks. No. Each method needs a reason, and these are the good ones:

- **Embedding**: the children are limited, owned by the parent and read with it. Cart lines, product variants, an order's lines and status.
- **Polymorphic containers**: several item types share a partition key, and one request reads or changes them together, maybe atomically with `TransactionalBatch`.
- **Change feed materialised views**: you have two or more kinds of request on the same data that need different partition keys. Shopper and merchant, user and device type, product and category.
- **All versions and deletes**: other systems need every state in between, or real deletes (price history, audit, exact copies, removal from a search index). You must also be able to run continuous backup.
- **Opt-in indexing with composites**: containers with many writes and large or uneven items, and a known, stable set of queries.
- **Session consistency with token passing**: use it for data where each user must see their own writes. It suits a stateless app (no user data kept on the server) with many instances or regions.

### When NOT to use it

- **Don't embed** data that grows without limit or is shared. "All reviews in the product item" and "all orders in the user item" grow until they cause failure.
- **Don't build a view** when one container with the right key already serves every request. Each view is one more thing to keep correct, monitor and rebuild.
- **Don't use the change feed to send business events.** It shows the state of items, not reasons, and it has no single order. If other teams depend on events, publish them on purpose (outbox).
- **Don't use all versions and deletes** when latest version plus soft deletes is enough. It needs continuous backup, and your readers must stay inside the backup period.
- **Don't turn off indexing** on a container whose queries still change every week. Start wide in development, measure, then make it smaller before production load.
- **Don't choose Strong** to fix a read-your-writes bug. Fix the session. **Don't put money in an eventually copied database** and hope consistency levels make it safe. There is a reason ShopScale's ledger (money records) lives in PostgreSQL ([Chapter 5](#db-postgres-mvcc)).
- **Don't turn on multi-region writes** for data where changes made at the same time cannot be merged safely, unless you have designed the merge.

### Hard boundaries and costs

| Limit | Value or behaviour | What to do in the design |
|---|---|---|
| Item size | Limited; check the current docs | Set a limit on every list inside an item. Use references beyond the limit. |
| Transactions | `TransactionalBatch` and stored procedures within one logical partition only | Keep items that must change together in one partition |
| Change feed order | Per partition key value only | Give every view item a version. Accept events in the wrong order. |
| Change feed delivery | At least once with the processor | Idempotent handlers |
| Latest version mode | No deletes, versions in between may be merged | Soft delete plus TTL, or use all versions and deletes |
| All versions and deletes | Needs continuous backup; history only within the backup period; .NET SDK 3.60.0 or later for the pull model | Alert on reader lag well inside the period |
| Change feed reads | Use the container's RUs | Low-priority readers; set throughput high enough for them |
| Indexing policy | One per container; changes rebuild online using spare RUs | Add before use, remove after; watch the rebuild progress |
| `ORDER BY` on several properties | Needs a matching composite index | Ship composites with the query |
| Strong and Bounded staleness | About double read RUs; Strong not available with multi-region writes | Use only where the difference matters |
| Session | Promise applies only to the holder of the session token | Pass the token across pods, services and regions |
| Multi-region writes | Conflicts, settled by LWW or a custom policy set when the container is created | Choose the policy and the model together |

These bad practices cost ShopScale in month 7:

1. **Copy containers that look like the write model.** Fix: one view container shaped by the readers' questions.
2. **Nightly copies for data that users see.** Fix: views updated by events with seconds of lag, and the screen shows the shopper's own write from the write response.
3. **Default indexing on a container with many writes.** Fix: opt-in paths and composites, measured with index metrics.
4. **Session consistency without passing the session.** Fix: carry the token in a cookie and in a header between services.
5. **Saying "make it Strong" without thinking.** Fix: a map of consistency per kind of data, and a decision record.

> **Mini-challenge:** Amit suggests storing each shopper's full order history inside one `userProfile` item, "so My orders is a single point read". A frequent shopper has 600 orders. Which rule from the lists above does this break, and what is a better design?
>
> <details><summary>Answer</summary>
>
> "Don't embed data that grows without limit." Order history grows forever. So the profile item grows towards the size limit, and every new order writes and indexes the whole history again. Keep one `userOrder` item per order under `pk u:userId`. Read "My orders" as one single-partition query, in pages, with a composite index on `(type, placedAt DESC)`.
>
> </details>

## Cross-engine comparison

"My indexed view is never old," Rahul says. "SQL Server updates it inside the same transaction."

"And every insert pays for it," you say.

Every database has the same modelling problems. The tools differ.

**In plain English:** every database can store nested data, keep copies for readers and offer weaker or stronger reads. The difference is who does the work. Relational databases do more for you inside one server. Cosmos DB does less, but works across regions and at any scale.

| Concern | Azure SQL Database and SQL Server | Azure Database for PostgreSQL flexible server | Azure Cosmos DB for NoSQL |
|---|---|---|---|
| **Embedding child data** | Normalised tables by default. The built-in `json` type is GA in Azure SQL and SQL Server 2025, with `JSON_OBJECTAGG` and `JSON_ARRAYAGG`. | `jsonb` columns with GIN indexes; arrays and composite types | The natural shape: nested JSON in one item |
| **Several types in one store** | One table for a class family, with a discriminator column (EF Core's default way for inheritance) | Same, or table inheritance | `type` discriminator in one container |
| **Materialised views** | **Indexed views**, updated at the same time inside the writing transaction, with many limits | `MATERIALIZED VIEW`, refreshed when you ask (`REFRESH ... CONCURRENTLY` needs a unique index) | You build it from the change feed, a little later, with any key |
| **Change capture** | Change data capture, change tracking; change event streaming in SQL Server 2025 is in preview | Logical decoding and logical replication | Change feed, latest version or all versions and deletes |
| **Index tuning** | Choose non-clustered indexes, included columns and filters; each index costs writes and log | Choose B-tree, GIN, BRIN, partial and expression indexes; each costs writes and WAL | Everything indexed by default; you opt paths **out** and add composites |
| **Read consistency, one region** | Isolation levels; RCSI (readers see saved versions, no waiting) on by default in Azure SQL Database | Isolation levels with MVCC (row versions); Read Committed default | Five consistency levels, Session by default |
| **Read-your-writes on replicas** | Readable secondaries and geo-replicas are updated later. Send reads that must be fresh to the primary. | Replicas are updated later. PostgreSQL 19's `WAIT FOR LSN` lets a standby read wait for a given position. | The session token carries the position; the SDK applies it |
| **Multi-region writes** | No: one primary, with geo-replication or failover groups for DR (disaster recovery) | No: one primary; several primaries need third-party tools | Yes, with conflict resolution policies |

Two patterns need a closer look, because they are the relational answers to this chapter's problems.

**SQL Server's indexed view** is a materialised view that is updated immediately. It always matches its base tables, because the engine updates it inside each writing transaction. That is also its cost: every insert into `dbo.Orders` pays to update the view, under the same locks.

Rahul thought about one for the merchant dashboard before the Cosmos DB view existed:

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

It suits totals read on the same database. It does not suit "every order for merchant 40017 today, newest first, with flash-sale write rates". The view's row for that merchant and day becomes very busy, and every checkout transaction must wait for it ([Chapter 4](#db-concurrency) explains why).

**PostgreSQL** offers the opposite choice. A materialised view is refreshed when you ask, so writes are cheap and the view is old between refreshes. For the read-your-writes problem on replicas, PostgreSQL 19 adds `WAIT FOR LSN`. It is the relational form of a session token:

```sql
-- PostgreSQL: on the primary, after the write, capture the position
SELECT pg_current_wal_lsn();          -- returned to the client with the write response

-- On a standby, before reading: wait until replay reaches that position.
-- Shape only: check the PostgreSQL 19 docs for the exact syntax and timeout options.
WAIT FOR LSN '0/3A1F2B8';
SELECT * FROM ledger.entries WHERE account_id = 42 ORDER BY entry_id DESC LIMIT 20;
```

The idea is the same as Cosmos DB's session token. Keep "the position of my write" with the user, and make the replica prove it has reached it before it answers.

> 🔗 **Deep dive:** isolation levels are not consistency levels, and the difference matters in interviews. See [Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models) in the System Design track. In this track, see [Chapter 4](#db-concurrency) for SQL Server isolation and [Chapter 5](#db-postgres-mvcc) for PostgreSQL MVCC.

## Scripts and Azure tuning

These .NET examples build the items, the projectors and the settings, then check the results.

> [!CAUTION]
> A projector that writes into the container it reads will see its own writes. Filter by item type.

All .NET examples use the **.NET SDK v3** (`Microsoft.Azure.Cosmos`) with a singleton `CosmosClient` set up as in [Chapter 7](#db-cosmos-partitioning).

### 1. Item models

A `catalog` product with variants, price, stock band and review summary stored inside it:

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

The `userOrder` keeps the source `version` from Azure SQL. The `merchantOrder` records which `userOrder` version it was built from. Both make repeats harmless.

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

The `default` branch matters. When a new item type is added to the container, old code must ignore it and not crash.

### 3. Atomic changes inside one shopper's partition

Moving a saved item into the cart means two item changes that must happen together. Both items share the hierarchical key, so `TransactionalBatch` makes the change atomic:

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

A small ASP.NET Core helper reads the token from a cookie or a forwarded header. It writes the newest token back after each write:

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

When the checkout service calls the cart service, it sends `x-shopscale-cosmos-session` on without change. Treat the token as opaque: do not parse it, and do not log it with user identifiers.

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

The upsert is idempotent because of how it is built: projecting the same `userOrder` twice gives the same `merchantOrder`. For stricter ordering, compare `sourceVersion` before writing, as in projector 1.

### 7. All versions and deletes on `catalog`: price history and search removal

First, the account must use **continuous backup**. This shows only the shape; check the current docs for tiers and how long data is kept:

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

Whether `Previous` is filled in, and what details a delete carries, depends on how the mode works today. Check the docs before you depend on either.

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

Index metrics add extra work. Turn them on while tuning, not on every production request.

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

A request may ask for a weaker level, but not a stronger one:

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

**Reads that arrive too early.** A read may bring a session token to a replica that has not caught up. This can give a 404 with a "read session not available" sub-status, which the SDK retries. A rising count means that copying delay is harming session reads:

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

That last query works only if the app records `requestCharge` as a custom property on each dependency. ShopScale's data access code does this.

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

"I know where each line comes from," Kiran says. "The one about session tokens still has headphones on it."

- [ ] A table of requests exists for every container, ranked by peak frequency. Every busy request is a point read or single-partition query.
- [ ] Every list inside an item has a written maximum length, checked in code.
- [ ] Every container that holds several types filters by `type` in every query, and code ignores unknown types.
- [ ] Items that must change together share a logical partition and use `TransactionalBatch` with ETags.
- [ ] Every view item carries a source version. Every projector is idempotent and handles input in the wrong order.
- [ ] Change feed projectors run with an estimator, and lag alerts fire well before any keep-period ends.
- [ ] Every view has a tested way to rebuild it from the source of truth.
- [ ] All versions and deletes is used only where history or deletes are required, and continuous backup is on for those accounts.
- [ ] Indexing policies are opt-in on containers with many writes, with composites for every `ORDER BY` on several properties and every filter plus sort.
- [ ] Index changes follow add before use and remove after use, and rebuild progress is watched.
- [ ] A written consistency map says which level each set of data needs, and why.
- [ ] Session tokens travel in a cookie for browsers and in a forwarded header between services.
- [ ] Multi-region writes are turned on only with a conflict policy designed for the item model.

## War stories

All three stories happened in other teams. Each one ends with a lesson you can reuse.

> **War story:** *The projector that ate its own tail.* The projector's own writes came back to it as new input. A team built a change feed projector that wrote summary items into the same container it was reading. They forgot to filter by type. Every summary write appeared in the feed and caused another summary write, again and again. RU use on the container reached its autoscale maximum within minutes, and shopper requests started to get 429s. **Lesson:** when a projector writes into the container it reads, filter its input by type (or write to another container). Set alerts on the projector's write rate as well as its lag.

> **War story:** *The index that vanished during the deploy.* In one release, a team replaced their indexing policy. They also shipped a query that needed a new composite index. The index rebuild took 40 minutes. During that time, the query failed or returned partial results, and merchants saw empty order lists. **Lesson:** add indexes in one release and wait for the rebuild to reach 100%. Then release the code that uses them. Remove indexes only after the code that used them is gone.

> **War story:** *Strong by accident.* Early on, a company set Strong consistency on a single-region account "because it's free with one region". Months later, they added a second region for disaster recovery and did not check the setting again. Every write now waited for the other region. Overnight, p99 write delay rose by the time of a trip between regions. For a week, nobody linked this to the new region. **Lesson:** consistency level and region layout are one decision. Put both in the same decision record, and read it again whenever you add a region.

## Interview corner

Cover each answer and say your own aloud first.

"In question 4, listen for one small word," Kiran says. "The shopper wants to see their *own* cart."

**Q1. When do you embed and when do you reference in Cosmos DB?**

Embed the child data when it is read with the parent nearly every time and is limited. It should also belong to the parent and change with it. Examples are cart lines, product variants and an order's lines. Reference it when it grows without limit, is shared, changes at its own times or is read in pages. Examples are reviews, products used by carts, and stock.

The common middle way is to reference and copy the few fields you show, then keep the copies fresh with the change feed. I would always give a number for the maximum length of an embedded list. More in [Tier 1](#db-interview-tier1).

**Q2. How do you build an order history that serves shoppers and merchants, when they need different partition keys?**

Keep the source of truth where the transactions are (ShopScale uses Azure SQL). Publish order events through an outbox, and build a read container keyed by shopper. Then use that container's change feed to build a second item type keyed by merchant and day.

Every view item carries a source version, so repeats and events in the wrong order do no harm. The projectors are idempotent, lag is measured with the change feed estimator, and the view can be rebuilt.

The screen shows the shopper's new order from the checkout response, so they never see the few seconds of lag. More in [Tier 2](#db-interview-tier2).

**Q3. Your Cosmos DB write RUs doubled. What do you check?**

First the indexing policy. By default every path is indexed, so large items with many attributes and long text pay for index updates on every write. I would measure `RequestCharge` for a typical write.

Then I would change to an opt-in policy that covers only queried paths, and add composites for the sorts. I would check with index metrics, and add new indexes before the code uses them. Next I would check whether items grew, whether lists grow without limit, and whether a projector rewrites items for no reason. More in [Tier 2](#db-interview-tier2).

**Q4. A shopper in a second region doesn't see their own cart update. Strong or Session?**

Session. The shopper needs to see their own writes. Session gives this at the lower read cost and with local write speed.

Strong would add a trip between regions to every write, about double the read RUs, and block multi-region writes. The real bug is that the session token stays in one `CosmosClient`, and the next request went to another pod.

Return the token from writes in a cookie, send it between services in a header, and pass it with reads. Also return the updated cart in the write response. More in [Tier 2](#db-interview-tier2).

**Q5. Would you enable multi-region writes for carts?**

Only with a conflict design. With lines inside one cart item, last writer wins would silently lose one of two adds from different regions. One choice is to keep a single write region, which fits a 300 ms budget for most parts of the world.

Other choices are a custom merge procedure, or lines as separate items so the adds do not clash. With separate items, the cart is a query, not a point read. I would also say that Strong is not possible with multi-region writes. More in [Tier 3](#db-interview-tier3).

## Check your understanding

1. Cart lines are embedded, and product reviews are referenced. Name the test that separates them.

<details><summary>Answer</summary>

Mainly whether there is a limit. A cart has at most 100 lines, but a popular product's reviews grow without limit. Also, other people write reviews at their own times.

</details>

2. In latest version mode, a product is created, its price changed twice, and it is deleted, all between two reads of the feed. What does a reader see?

<details><summary>Answer</summary>

Maybe only the latest version before the delete, or nothing at all once it is deleted. Latest version mode merges the versions in between and never shows deletes. All versions and deletes would show all four changes.

</details>

3. A projector handles a batch again after a crash. What stops it from damaging the view?

<details><summary>Answer</summary>

Idempotent writes with a version check. Each view item carries the source version, and older or equal versions are ignored.

</details>

4. Why does excluding `/*` from the `carts` indexing policy make almost no difference to reads?

<details><summary>Answer</summary>

Almost every `carts` request is a point read by `id` and partition key, which does not use the index. The few queries filter on `type`, `status` and `updatedAt`, which are still included.

</details>

5. A shopper adds an item on pod A and reads the cart on pod B in another region. Under Session consistency, what must pod B have to be sure the item is there?

<details><summary>Answer</summary>

The session token from pod A's write response. It travels in the shopper's cookie or a forwarded header, and pod B passes it with the read.

</details>

6. Would you switch carts to multi-region writes with last-writer-wins?

<details><summary>Answer</summary>

Not with lines inside the item: two adds at the same time in different regions would silently lose one. Keep a single write region, or first design a merge (custom procedure, or lines as separate items).

</details>

## Key takeaways

1. **Model the questions, not the entities.** Write the table of requests first. Every item shape must be explained by it.
2. **Embed what is limited, owned and read together. Reference the rest.** Copy the fields you show where that saves a lookup.
3. **One container can hold many item types** with a `type` discriminator. Keep together what is read and changed together, and use `TransactionalBatch` for all-or-nothing changes inside a partition.
4. **The change feed builds materialised views.** Latest version for current state. All versions and deletes (GA 2026-06-02, continuous backup required) for history and deletes. Make views idempotent, versioned, measured and able to be rebuilt.
5. **Indexing adds cost to every write.** Include only the paths you query, add composites for sorts, and add indexes before the code that needs them.
6. **Five consistency levels, Session by default.** Strong and Bounded staleness cost about double on reads. Strong cannot be used with multi-region writes.
7. **Session consistency needs the session token to travel** with the user across pods, services and regions.
8. **Multi-region writes means conflicts.** Choose the conflict policy and the item model together.

You have now seen all three database engines in depth. Next, [Chapter 9](#db-schema-migrations) covers changing schemas (table designs) without downtime, and [Chapter 10](#db-cloud-migrations) covers moving whole databases. The simple rules from this chapter are collected on the [cheat sheet](#db-cheatsheet).

## Next steps

- [Chapter 9 · Zero-downtime schema changes with expand and contract](#db-schema-migrations)
- [Chapter 7 · Thinking in NoSQL: Cosmos DB partitioning and RU economics](#db-cosmos-partitioning)
- [Interview bank · Tier 2, parameter sniffing, MVCC, partition keys and RU tuning](#db-interview-tier2)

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
