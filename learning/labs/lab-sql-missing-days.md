---
title: The chart that hid the bad days
kind: sql
topic: Data
level: Easy
minutes: 20
read: de-elt-medallion, db-interview-tier1
summary: Give a sales chart one row for every day, also for the days when nothing was sold.
---

## Story

Mohan, the product manager, looks at the sales chart of early March. The line goes nicely from one point to the next, and the average looks good. But Pankaj from support remembers it differently: on 4 March the payment page was broken for the whole day. Why does the chart show nothing special? Nisha looks at the data behind it. There are only six rows for ten days. A day without a sale has no row in the table, so it has no row in the result, and the chart draws a straight line over the hole. The worst days are exactly the days that nobody can see.

## Your task

1. Return one row for **each day** from 1 March to 10 March 2026, in this order. Both ends belong to it.
2. The columns are `day` (a date), `orders` (number of paid orders) and `total` (sum of the paid orders).
3. Only orders with the status `paid` count. A day without a paid order shows 0 and 0, not NULL.

## Setup

```sql
create table orders (
  id        int generated always as identity primary key,
  placed_on date not null,
  status    text not null check (status in ('paid', 'cancelled')),
  total     int  not null
);

insert into orders (placed_on, status, total) values
  ('2026-02-28', 'paid',      999),
  -- 1 March: nothing
  ('2026-03-02', 'paid',      500), ('2026-03-02', 'paid', 700),
  ('2026-03-03', 'paid',      400), ('2026-03-03', 'cancelled', 5000),
  -- 4 March: the payment page was broken
  ('2026-03-05', 'paid',      900),
  ('2026-03-06', 'paid',      300), ('2026-03-06', 'paid', 300),
  ('2026-03-07', 'cancelled', 800),   -- one order, but not paid
  ('2026-03-08', 'paid',      650),
  ('2026-03-09', 'paid',      250),
  -- 10 March: nothing
  ('2026-03-11', 'paid',      777);
```

## Starter

```sql
-- Correct numbers, but only for days that have a paid order.
select placed_on  as day,
       count(*)   as orders,
       sum(total) as total
from orders
where status = 'paid'
  and placed_on between date '2026-03-01' and date '2026-03-10'
group by placed_on
order by placed_on;
```

## Check

```js
// A day as text. The second part repairs a timestamp that was read in local time.
const day = (v) => {
  if (!(v instanceof Date)) return String(v).slice(0, 10);
  const local = v.getUTCHours() || v.getUTCMinutes();
  return new Date(+v - (local ? v.getTimezoneOffset() * 60000 : 0)).toISOString().slice(0, 10);
};
const at = (d) => rows.filter((r) => day(r.day) === `2026-03-${d}`).map((r) => [r.orders, r.total].map((x) => (x === null ? null : Number(x))));

test("There is one row for each of the ten days, in order", async () => {
  equal(rows.map((r) => day(r.day)), ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"].map((d) => `2026-03-${d}`), "The days are wrong.");
});

test("Days with paid orders keep their numbers", async () => {
  equal([at("02"), at("05"), at("06")], [[[2, 1200]], [[1, 900]], [[2, 600]]], "Orders and total of 2, 5 and 6 March.");
});

test("A day without any order shows 0 orders and a total of 0", async () => {
  equal(at("04"), [[0, 0]], "Orders and total of 4 March.");
});

test("The first and the last day are there, although nothing was sold", async () => {
  equal([at("01"), at("10")], [[[0, 0]], [[0, 0]]], "Orders and total of 1 and 10 March.");
});

test("Cancelled orders don't count, but their day is still there", async () => {
  equal([at("03"), at("07")], [[[1, 400]], [[0, 0]]], "Orders and total of 3 and 7 March.");
});
```

## Hint 1

A query can't return a day that it doesn't know. The table `orders` doesn't know 4 March. So first make a list of all days, and then look for the orders of each day.

## Hint 2

`select d::date as day from generate_series(date '2026-03-01', date '2026-03-10', interval '1 day') as d` gives the ten days. Take this list as the first table, and add the orders with a `left join`.

## Hint 3

Two traps. When `status = 'paid'` stands in `where`, the empty days disappear again, because their status is NULL. Put it into the `on` part of the join. And `count(*)` counts the empty row as 1. Use `count(o.id)`, and `coalesce(sum(o.total), 0)`.

## Solution

```sql
with days as (
  select d::date as day
  from generate_series(date '2026-03-01', date '2026-03-10', interval '1 day') as d
)
select days.day,
       count(o.id)               as orders,   -- counts only rows that really have an order
       coalesce(sum(o.total), 0) as total     -- the sum of nothing is NULL, not 0
from days
left join orders o
       on o.placed_on = days.day
      and o.status = 'paid'                   -- here, not in "where"
group by days.day
order by days.day;
```

## Why it works

The calendar decides which rows exist, and the orders only fill them. A `left join` keeps each day, also without a partner. A condition on `orders` in the `where` part runs after the join. For an empty day the status is NULL, so the condition isn't true and the day is lost again. In the `on` part, the same condition only decides which orders are joined.

Missing days also make an average wrong. This period has a total of 4,000. Divided by six rows, that is 667. Divided by ten real days, it is 400. A data warehouse therefore has a calendar table with one row for each day, often with holidays and financial years.

## Try next

Make the same report for each day **and** each status. Use a `cross join` between the days and the two statuses first. How many rows do you expect?
