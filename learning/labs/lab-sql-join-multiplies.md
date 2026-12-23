---
title: The customer who paid 2,400 for an order of 1,200
kind: sql
topic: Data
level: Easy
minutes: 25
read: db-interview-tier1, net-efcore
summary: Find out why a join makes sums too high, and get correct totals from two lists that belong to one order.
---

## Story

Seema from finance wants one line for each order: the price of all items, the money that came in, and what is still open. Amit joins the orders with the items and the payments and adds everything up. He tests it with a small order: one item, one payment. The numbers are perfect. In the real report, order 2 has a value of 1,200, but the line says that the customer paid 2,400. Seema almost sends the customer a refund. Amit first thinks that somebody paid twice. But in the table `payments`, everything is correct. The extra money is born inside the query.

## Your task

1. Return one row for each order with these columns: `order_id`, `customer`, `items_total`, `paid_total`, `open_amount`.
2. `items_total` is the sum of `price * quantity`. `paid_total` is the sum of all payments. `open_amount` is the first minus the second.
3. An order without a payment must be in the list, with `paid_total` 0.

## Setup

```sql
create table orders (
  id       int primary key,
  customer text not null
);
create table items (
  id       int generated always as identity primary key,
  order_id int  not null references orders,
  product  text not null,
  price    int  not null,
  quantity int  not null
);
create table payments (
  id       int generated always as identity primary key,
  order_id int not null references orders,
  amount   int not null
);

insert into orders values (1, 'Geeta'), (2, 'Raju'), (3, 'Lata'), (4, 'Babu');

insert into items (order_id, product, price, quantity) values
  (1, 'Lamp',  800, 1),
  (2, 'Chair', 500, 2), (2, 'Cloth', 200, 1),
  (3, 'Pen',   100, 1), (3, 'Book',  100, 1), (3, 'Bag', 400, 1),   -- two items with the same price
  (4, 'Clock', 650, 1), (4, 'Box',   150, 1);

insert into payments (order_id, amount) values
  (1, 800),
  (2, 1200),
  (3, 200), (3, 200);                                               -- two equal parts, 200 still open
```

## Starter

```sql
-- Correct for order 1. But what happens when an order has two items?
select o.id as order_id,
       o.customer,
       sum(i.price * i.quantity)                 as items_total,
       sum(p.amount)                             as paid_total,
       sum(i.price * i.quantity) - sum(p.amount) as open_amount
from orders o
join items i    on i.order_id = o.id
join payments p on p.order_id = o.id
group by o.id, o.customer
order by o.id;
```

## Check

```js
const line = (id) => rows.filter((r) => Number(r.order_id) === id)
  .map((r) => ["items_total", "paid_total", "open_amount"].map((c) => (r[c] == null ? null : Number(r[c]))));

test("Each order has exactly one row", async () => {
  equal(rows.map((r) => `${r.order_id} ${r.customer}`).sort(), ["1 Geeta", "2 Raju", "3 Lata", "4 Babu"], "The orders in your result are wrong.");
});

test("The simple order is still correct", async () => {
  equal(line(1), [[800, 800, 0]], "Order 1: items, paid, open.");
});

test("Two items don't count one payment twice", async () => {
  equal(line(2), [[1200, 1200, 0]], "Order 2: items, paid, open.");
});

test("Equal prices and equal payments all count", async () => {
  equal(line(3), [[600, 400, 200]], "Order 3: items, paid, open.");
});

test("An order without a payment is completely open", async () => {
  equal(line(4), [[800, 0, 800]], "Order 4: items, paid, open.");
});
```

## Hint 1

Remove `group by` and all `sum(...)` for a moment, and select the plain columns for order 3. How many rows do you get for three items and two payments? How often do you see each payment?

## Hint 2

`sum(distinct ...)` looks like a repair, but it also removes two real payments of the same amount. Look at order 3. It is better to have only one row for each order **before** the join.

## Hint 3

Write two small queries in `with`: one groups the items by `order_id`, the other groups the payments by `order_id`. Join both to `orders`. Use `left join` and `coalesce(..., 0)`, because order 4 has no payment.

## Solution

```sql
with item_sums as (            -- one row for each order
  select order_id, sum(price * quantity) as total
  from items
  group by order_id
),
payment_sums as (              -- one row for each order
  select order_id, sum(amount) as total
  from payments
  group by order_id
)
select o.id as order_id,
       o.customer,
       coalesce(i.total, 0)                        as items_total,
       coalesce(p.total, 0)                        as paid_total,
       coalesce(i.total, 0) - coalesce(p.total, 0) as open_amount
from orders o
left join item_sums i    on i.order_id = o.id
left join payment_sums p on p.order_id = o.id
order by o.id;
```

## Why it works

A join gives every combination that fits. Three items and two payments of one order make six rows. So each item counts twice and each payment three times. Items and payments have nothing to do with each other. They only share the order. When you add up each list first, every join finds at most one row, and nothing can repeat.

The fault is dangerous because small test data doesn't show it. A good test order has at least two rows in **each** list.

EF Core has a relative of this problem. Two `Include` calls for two lists make one large join. EF Core repairs the objects, but many repeated rows travel over the network. `AsSplitQuery()` sends several queries instead.

## Try next

Add a table `parcels` with two parcels for order 2 and join it directly to your result. Which numbers become wrong now?
