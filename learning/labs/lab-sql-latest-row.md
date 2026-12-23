---
title: The latest order of each customer
kind: sql
topic: Data
level: Medium
minutes: 20
read: sa-m15, de-elt-medallion
summary: Get one complete row for each customer with a window function, not a mix of several rows.
---

## Story

Pankaj from support needs a list with the last order of each customer: the order number, the date and the total. A junior developer, Neha, wrote a query with `max()` for each column. It looked good, and nobody checked it. Then a client, Mary, called about a wrong amount. The list showed the date of her new order, but the total of an older, more expensive one. The query had put together values from different rows. Such a mistake gives no error message. Support had already told eleven customers the wrong amount. Now Neha and Rahul repair it together.

## Your task

1. Return one row for each customer who has an order, with these columns: `customer`, `order_id`, `placed_on`, `total`.
2. All values must come from the same order: the newest one by `placed_on`.
3. When a customer has two orders on the same day, take the one with the higher `order_id`.

## Setup

```sql
create table orders (
  order_id  int primary key,
  customer  text not null,
  placed_on date not null,
  total     int  not null
);

insert into orders values
  (1, 'Mary',   '2026-01-10', 9000),
  (2, 'John',   '2026-02-01', 1200),
  (3, 'Mary',   '2026-03-05', 1500),
  (4, 'Sarah',  '2026-03-07', 2500),
  (5, 'Sarah',  '2026-03-07', 800),
  (6, 'John',   '2026-02-20', 700),
  (9, 'David',  '2026-01-15', 4000),   -- a late import: high number, old date
  (7, 'David',  '2026-04-02', 3100),
  (8, 'Emma',   '2026-04-03', 600);
```

## Starter

```sql
-- One row for each customer, but the values come from different orders.
select customer,
       max(order_id)  as order_id,
       max(placed_on) as placed_on,
       max(total)     as total
from orders
group by customer
order by customer;
```

## Check

```js
const of = (name) => rows.filter((r) => r.customer === name);
const day = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

test("Each customer has exactly one row", async () => {
  equal(rows.map((r) => r.customer).sort(), ["David", "Emma", "John", "Mary", "Sarah"], "The customers in your result are wrong.");
});

test("Mary's total comes from her newest order", async () => {
  equal(Number(of("Mary")[0]?.total), 1500, "The total is wrong.");
});

test("A high order number with an old date isn't the latest", async () => {
  equal(Number(of("David")[0]?.order_id), 7, "The order number of David is wrong. The date decides, not the number.");
});

test("With two orders on one day, the higher order number wins", async () => {
  equal(Number(of("Sarah")[0]?.order_id), 5, "The order number of Sarah is wrong.");
  equal(Number(of("Sarah")[0]?.total), 800, "The total of Sarah is wrong.");
});

test("Every row is one real order from the table", async () => {
  const real = await q("select order_id, customer, placed_on::text as d, total from orders");
  ok(rows.length > 0, "Your last statement gave no rows.");
  for (const r of rows) ok(real.some((x) => x.order_id === Number(r.order_id) && x.customer === r.customer && x.d === day(r.placed_on) && x.total === Number(r.total)),
    `The row of ${r.customer} doesn't exist in the table. It is a mix of several orders.`);
});
```

## Hint 1

Don't calculate each column alone. First give each order of a customer a number: 1 for the newest, 2 for the next. Then keep number 1.

## Hint 2

`row_number() over (partition by ... order by ...)` gives these numbers. `partition by` starts again at 1 for each customer. `order by` decides who gets the 1.

## Hint 3

You can't write `where row_number() ... = 1` directly, because `where` runs before the window function. Put the numbered query inside `with numbered as ( ... )` and filter outside. Sort by `placed_on desc, order_id desc`.

## Solution

```sql
with numbered as (
  select customer, order_id, placed_on, total,
         row_number() over (
           partition by customer                    -- start again for each customer
           order by placed_on desc, order_id desc   -- newest first, clear when equal
         ) as n
  from orders
)
select customer, order_id, placed_on, total
from numbered
where n = 1
order by customer;
```

## Why it works

`group by` makes one new row from many, and each `max()` looks for its own winner. A window function keeps every row as it is and only adds a number. So the row with number 1 is one real order, with all its values. The second sort column is important: without it, two orders on one day are equal, and the database may choose a different one each time.

You use this pattern often: the latest status of a parcel, the latest price, the newest event for each device. PostgreSQL also has the short form `distinct on (customer)`. In EF Core, `GroupBy(...).Select(g => g.OrderByDescending(...).First())` creates a similar query. An index on `(customer, placed_on desc, order_id desc)` helps when each customer has many orders.

## Try next

Change `n = 1` to `n <= 2` and look at the result. Then replace `row_number()` with `rank()`, remove `order_id desc`, and watch what happens to Sarah.
