---
title: Three columns with the same number
kind: sql
topic: Data
level: Easy
minutes: 20
read: de-elt-medallion, db-interview-tier1
summary: Turn rows into columns, one row per month and one column per status, and learn what count really counts.
---

## Story

Anita, the head of sales, wants a small table for her Monday meeting. One line for each month, and next to it the number of paid, cancelled and returned orders. Neha writes the query in five minutes. It runs, the columns have good names, and the table looks tidy. In the meeting, Anita stops at January 2026. "Three orders in January, three paid, three cancelled and three returned? How can one order be all of this?" Nobody has an answer. Neha looks at the query again. Each condition is written correctly. But `count` doesn't do what she thinks.

## Your task

1. Return one row for each month that has an order, the oldest first. `month` is a text such as `2026-01`.
2. Add the columns `paid`, `cancelled` and `returned`: the number of orders with this status. Show 0 when there are none.
3. Add `paid_total`: the sum of `total` of the paid orders only. Show 0, not NULL, when there are none.

## Setup

```sql
create table orders (
  id        int generated always as identity primary key,
  placed_on date not null,
  status    text not null check (status in ('new', 'paid', 'cancelled', 'returned')),
  total     int  not null
);

insert into orders (placed_on, status, total) values
  ('2025-01-20', 'paid',      100),    -- January, but one year earlier
  ('2025-12-05', 'paid',      400), ('2025-12-09', 'paid',      600),
  ('2025-12-24', 'returned',  900),
  ('2026-01-03', 'paid',      250), ('2026-01-15', 'cancelled', 700),
  ('2026-01-31', 'returned',  300),
  ('2026-02-02', 'cancelled', 800), ('2026-02-14', 'cancelled', 150),
  ('2026-02-20', 'new',       500);
```

## Starter

```sql
-- One row for each month is fine. But look at the numbers.
select to_char(placed_on, 'YYYY-MM') as month,
       count(status = 'paid')        as paid,
       count(status = 'cancelled')   as cancelled,
       count(status = 'returned')    as returned,
       sum(total)                    as paid_total
from orders
group by month
order by month;
```

## Check

```js
const line = (month) => rows.filter((r) => r.month === month)
  .map((r) => ["paid", "cancelled", "returned", "paid_total"].map((c) => (r[c] == null ? null : Number(r[c]))));

test("Each month has one row, the oldest first", async () => {
  equal(rows.map((r) => r.month), ["2025-01", "2025-12", "2026-01", "2026-02"], "The months are wrong.");
});

test("Each status is counted in its own column", async () => {
  equal(line("2026-01").map((x) => x.slice(0, 3)), [[1, 1, 1]], "January 2026: paid, cancelled, returned.");
  equal(line("2025-12").map((x) => x.slice(0, 3)), [[2, 0, 1]], "December 2025: paid, cancelled, returned.");
});

test("paid_total has only the money of paid orders", async () => {
  equal(line("2025-12").map((x) => x[3]), [1000], "paid_total of December 2025.");
  equal(line("2026-01").map((x) => x[3]), [250], "paid_total of January 2026.");
});

test("A month without a paid order shows 0 and not NULL", async () => {
  equal(line("2026-02"), [[0, 2, 0, 0]], "February 2026: paid, cancelled, returned, paid_total.");
});

test("January of last year stays alone", async () => {
  equal(line("2025-01"), [[1, 0, 0, 100]], "January 2025: paid, cancelled, returned, paid_total.");
});
```

## Hint 1

`count(x)` counts every row where `x` isn't NULL. For a cancelled order, `status = 'paid'` is `false`. Is `false` the same as NULL?

## Hint 2

PostgreSQL can give each count its own condition: `count(*) filter (where ...)`. Only the rows that fit go into this one count. All other counts still see their own rows.

## Hint 3

`filter` also works for `sum`. In February no order is paid, so `sum` gets no rows and returns NULL. Put `coalesce(..., 0)` around the whole expression: `coalesce(sum(total) filter (where status = 'paid'), 0)`.

## Solution

```sql
select to_char(placed_on, 'YYYY-MM')                  as month,
       count(*) filter (where status = 'paid')        as paid,
       count(*) filter (where status = 'cancelled')   as cancelled,
       count(*) filter (where status = 'returned')    as returned,
       coalesce(sum(total) filter (where status = 'paid'), 0) as paid_total
from orders
group by month
order by month;
```

## Why it works

`count(status = 'paid')` counts answers, not good answers. "No" is also an answer, so every row counts. Only NULL is left out. With `filter`, each column looks at its own part of the rows, and the table is read only once.

Not every database has `filter`. In SQL Server, write `sum(case when status = 'paid' then 1 else 0 end)`. There is also a `PIVOT` command in SQL Server, but you must write the columns there as well.

The columns are fixed in the query. If a new status comes, no column shows it, and nobody sees an error. A control column with `count(*)` for all orders helps: if the parts don't sum to it, something is missing.

## Try next

February has three orders, but your three counts together give two. Add the column `other`, so that no order can hide.
