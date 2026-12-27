---
title: Five calls, but only three people
kind: sql
topic: Data
level: Easy
minutes: 20
read: sql-joins
summary: Repair a join that loses two orders, shows another one three times, and still has the right number of rows.
---

## Story

The street in front of the Station shop is closed from tomorrow. Everybody with an open order there must be called today, and told to come to Old Market. Neha has made the list. Kavya knows that the shop has five open orders, and the list has five rows. So she begins to call. The third time, Usha says: "You again?" At four o'clock, two customers still know nothing. The query runs without an error. Neha looks at it once more, table by table.

## Your task

1. Run the starter. Compare the numbers in `id` with the open orders at Station: `select * from orders;`.
2. Repair the query, so that every open order at Station is there exactly once. Open means: the status isn't `collected`.
3. Show the columns `id`, `customer`, `phone` and `tailor`. If an order has no tailor yet, `tailor` stays empty.
4. Sort by `id`.

## Setup

```sql
create table customers (id int primary key, name text not null, phone text not null);
create table tailors   (id int primary key, name text not null);
create table orders (
  id          int  primary key,
  customer_id int  not null references customers,
  tailor_id   int  references tailors,        -- empty until somebody takes the order
  shop        text not null,
  status      text not null
);
create table visits (
  id       int  primary key,
  order_id int  not null references orders,
  reason   text not null
);

insert into customers values
  (1, 'Usha', '4432'), (2, 'Shyam', '4498'), (3, 'Asha', '4465'),
  (4, 'Sonu', '4509'), (5, 'Usha', '4520'), (6, 'Babu', '4454');
insert into tailors values (1, 'Raju'), (2, 'Lata');
insert into orders values
  (201, 1, 1,    'Station',    'stitching'),
  (202, 2, 2,    'Station',    'ready'),
  (203, 3, 1,    'Station',    'stitching'),
  (204, 4, null, 'Station',    'cutting'),
  (205, 5, 2,    'Station',    'cutting'),
  (206, 6, 1,    'Old Market', 'ready'),
  (207, 2, 2,    'Station',    'collected');
insert into visits values
  (1, 201, 'measure'), (2, 201, 'first fitting'), (3, 201, 'second fitting'),
  (4, 202, 'measure'), (5, 203, 'measure'), (6, 204, 'measure'),
  (7, 206, 'measure'), (8, 207, 'measure');
```

## Starter

```sql
-- Work here
select o.id, c.name as customer, c.phone, t.name as tailor
from orders o
join customers c on c.id = o.customer_id
join tailors t   on t.id = o.tailor_id
join visits v    on v.order_id = o.id
where o.shop = 'Station'
  and o.status <> 'collected'
order by o.id;
```

## Check

```js
const ids = rows.map((r) => Number(r.id));

test("Nobody is called twice for the same order", async () => {
  ok(ids.length > 0 && new Set(ids).size === ids.length, "An order number is in the list more than once.");
});

test("An order without a tailor is on the list too", async () => {
  ok(ids.includes(204), "Order 204 is missing. It has no tailor yet.");
  equal(rows.find((r) => Number(r.id) === 204).tailor, null, "Order 204 has no tailor, so the field should be empty.");
});

test("An order without a visit is on the list too", async () => {
  ok(ids.includes(205), "Order 205 is missing. Which table has no row for it?");
});

test("Only open orders at Station are on the list", async () => {
  ok(ids.length > 0 && !ids.includes(206) && !ids.includes(207), "An order of another shop, or a collected one, is on the list.");
});

test("Each order has the right person and the right phone number", async () => {
  equal(rows.map((r) => r.id + " " + r.customer + " " + r.phone), ["201 Usha 4432", "202 Shyam 4498", "203 Asha 4465", "204 Sonu 4509", "205 Usha 4520"], "The people, the numbers or the order of the rows isn't right yet.");
});
```

## Hint 1

Write down what one row of the answer should be: one open order. Then ask for each `join`: how many partners can one order have in this table? None, one or many?

## Hint 2

One order can have three visits, or none. Do you need the table `visits` for the four columns of this list?

## Hint 3

Take the line with `visits` out. That repairs the double rows and brings order 205 back. Order 204 has no tailor, so a normal `join` throws it away. Which join keeps every row from the left?

## Solution

```sql
select o.id, c.name as customer, c.phone, t.name as tailor
from orders o
join customers c     on c.id = o.customer_id   -- every order has exactly one customer
left join tailors t  on t.id = o.tailor_id     -- the tailor may be missing
where o.shop = 'Station'
  and o.status <> 'collected'
order by o.id;                                 -- no visits: the question doesn't need them
```

## Why it works

A join gives one row for each pair. Order 201 had three visits, so it was there three times. Order 205 had no visit, and order 204 had no tailor, so both were gone. Two too many and two too few: the list still had five rows.

The table `visits` brought nothing to the four columns. It only changed the number of rows. So the best repair is to leave it out. `distinct` would hide the double rows, but it can't bring back the lost ones.

There are two customers called Usha. The query is safe, because it joins on the number and not on the name.

In real systems, this happens when a report gets "one more table" every few months.

## Try next

Put `left join visits v on v.order_id = o.id` back in. How many rows do you get now, and which order number is there more than once?
