---
title: The function that hid the index
kind: sql
topic: Data
level: Medium
minutes: 20
read: db-indexing, db-execution-plans
summary: Rewrite a condition so that PostgreSQL can use the index that is already there.
---

## Story

Each morning Seema from finance opens the report "orders of one day". It takes longer every month. Anjali looks at the code and finds an index on `placed_at`, exactly the column of the report. But the plan shows that PostgreSQL reads the complete table. The reason is one small word in the query: a function around the column. The index has the values of `placed_at`, but the query asks for the values of `date(placed_at)`, and these aren't in the index. A second index would repair it too, but each index makes inserts slower. She wants to change only the query.

## Your task

1. The view `orders_of_the_day` shows all orders of 15 March 2026. Rewrite its condition, so that the column `placed_at` stands alone, without a function.
2. The result must stay exactly the same: from the first moment of 15 March up to, but not including, the first moment of 16 March.
3. Don't create a new index.

## Setup

```sql
create table orders (
  id        int primary key,
  placed_at timestamp not null,
  total     int not null
);

insert into orders
select g,
       timestamp '2026-01-01 00:00:00' + g * interval '7 minutes',
       100 + g % 900
from generate_series(1, 40000) g;

-- Three orders at the edges of the day
insert into orders values
  (50001, '2026-03-15 00:00:00', 500),
  (50002, '2026-03-15 23:59:59.7', 700),
  (50003, '2026-03-16 00:00:00', 900);

create index ix_orders_placed_at on orders (placed_at);
analyze orders;
```

## Starter

```sql
create view orders_of_the_day as
select id, placed_at, total
from orders
where date(placed_at) = date '2026-03-15';   -- change this condition

explain (costs off) select * from orders_of_the_day;
```

## Check

```js
const ids = async () => (await q("select id from orders_of_the_day order by id")).map((r) => r.id);

test("The report uses the index on placed_at", async () => {
  const p = await plan("select * from orders_of_the_day");
  ok(!p.includes("Seq Scan"), "PostgreSQL still reads the complete table.");
  ok(p.includes("ix_orders_placed_at"), "The plan doesn't use ix_orders_placed_at.");
});

test("The report has the same orders as before", async () => {
  const want = (await q("select id from orders where to_char(placed_at, 'YYYY-MM-DD') = '2026-03-15' order by id")).map((r) => r.id);
  const got = await ids();
  equal(got.length, want.length, "The number of orders is wrong.");
  equal(got, want);
});

test("An order in the last second of the day is in the report", async () => {
  ok((await ids()).includes(50002), "Order 50002 from 23:59:59.7 is missing. Look at the end of your range.");
});

test("An order at midnight of the next day isn't in the report", async () => {
  ok(!(await ids()).includes(50003), "Order 50003 belongs to 16 March.");
});

test("There is no new index", async () => {
  const r = await q("select 1 from pg_index where indrelid = 'orders'::regclass");
  equal(r.length, 2, "Only the primary key and ix_orders_placed_at should be there.");
});
```

## Hint 1

An index is a sorted list of `placed_at`. What is the first value of the day in this list, and where does the day end?

## Hint 2

Write two conditions: one for the start and one for the end. The column stands alone on the left side of both.

## Hint 3

Don't use `between`: it includes the end value, so midnight of the next day comes in too. Use `>=` for the start and `<` for the next day.

## Solution

```sql
create view orders_of_the_day as
select id, placed_at, total
from orders
where placed_at >= timestamp '2026-03-15'
  and placed_at <  timestamp '2026-03-16';   -- the end isn't included

explain (costs off) select * from orders_of_the_day;
```

## Why it works

The index is sorted by `placed_at`. A range with a start and an end is one connected piece of this list, so PostgreSQL jumps to the start and reads until the end. With `date(placed_at)`, it must calculate the function for every row first. A condition that can use an index is called "sargable" (search argument able).

The same happens with `lower(email)`, `year(order_date)` or `price * 1.18 > 500`. Move the calculation to the other side, away from the column. In EF Core, `o.PlacedAt.Date == day` creates such a function in the SQL. Write `o.PlacedAt >= day && o.PlacedAt < day.AddDays(1)`. When you really need the function, PostgreSQL can create an index on the expression.

## Try next

Make the range one complete year, then run it again. Watch the plan: when the range has most of the rows, PostgreSQL goes back to `Seq Scan`, and that is correct.
