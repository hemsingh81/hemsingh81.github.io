---
title: The index knows the answer already
kind: sql
topic: Data
level: Medium
minutes: 25
read: db-indexing, db-execution-plans
summary: Add one value to an index, so that the database doesn't need to open the table at all.
---

## Story

Each customer page of a shop shows a small chart with the money spent this year. The query is simple and has an index. Still, Suresh sees that it causes most of the disk reads. The rows of one customer are spread over the whole table, and each row is wide, with an address and a long note. For each order, PostgreSQL finds the place in the index and then opens another page of the table, only to read one small number. Nisha has an idea. What if this number is already in the index? But the index must stay small, because every insert has to update it.

## Your task

The query of the chart is in the starter. Don't change it.

1. Change the index so that PostgreSQL can answer the query from the index alone. The plan then says `Index Only Scan`.
2. The plan must not have a `Sort` step.
3. The index must not hold the wide columns `address` and `note`.
4. Keep only one index besides the primary key.

After your SQL, the checks run `vacuum analyze orders`, as PostgreSQL does it itself from time to time.

## Setup

```sql
create table orders (
  id          int primary key,
  customer_id int  not null,
  placed_on   date not null,
  total       int  not null,
  address     text not null,
  note        text not null
);

insert into orders
select n,
       (n * 7919) % 1000,                          -- 1,000 customers, spread over the table
       date '2025-01-01' + (n * 31) % 700,
       100 + (n * 37) % 5000,
       'House ' || n || ', Station Road, Pune',
       repeat('Please ring the bell. ', 8)
from generate_series(1, 40000) as n;

analyze orders;
```

## Starter

```sql
-- Finds the rows quickly, but then opens the table for each one.
create index orders_chart on orders (customer_id, placed_on);

-- The query of the chart
select placed_on, total
from orders
where customer_id = 42
  and placed_on >= date '2026-01-01'
order by placed_on;
```

## Check

```js
const chart = "select placed_on, total from orders where customer_id = 42 and placed_on >= date '2026-01-01' order by placed_on";
await fails("vacuum analyze orders");
await q("set enable_bitmapscan = off");     // fewer kinds of plans, so the result is easier to read
const steps = await plan(chart);
const indexes = await q(`select c.relname as name, pg_get_indexdef(i.indexrelid) as def
  from pg_index i join pg_class c on c.oid = i.indexrelid
  where i.indrelid = 'orders'::regclass and not i.indisprimary`);

test("The query is answered from the index alone", async () => {
  ok(steps.includes("Index Only Scan"), `PostgreSQL still opens the table. The plan is: ${steps}`);
});

test("The index finds the customer and the date directly", async () => {
  const cond = steps.split("\n").find((s) => s.includes("Index Cond")) || "";
  ok(indexes.some((i) => /\(customer_id, placed_on/.test(i.def)), "Searching needs the customer first, then the date. Otherwise PostgreSQL walks through the entries of all customers.");
  ok(cond.includes("customer_id") && cond.includes("placed_on"), `Both conditions must be in the line "Index Cond". The plan is: ${steps}`);
});

test("No extra sorting is needed", async () => {
  ok(!steps.includes("Sort"), `The rows come in the wrong order from the index and are sorted again. The plan is: ${steps}`);
});

test("The wide columns are not in the index", async () => {
  ok(indexes.length > 0, "There is no index besides the primary key.");
  equal(indexes.filter((i) => /\b(address|note)\b/.test(i.def)).map((i) => i.name), [], "These indexes hold a wide column.");
});

test("There is only one index besides the primary key", async () => {
  equal(indexes.length, 1, "Each extra index makes every insert slower. Number of indexes:");
});
```

## Hint 1

Write down all columns that the query uses: in `select`, in `where` and in `order by`. If one of them isn't in the index, PostgreSQL must open the table. Which one is missing?

## Hint 2

The columns for searching and sorting come first, in the order that you have now. The missing column is only carried along. Nobody searches by it. PostgreSQL has a special word for such columns at the end of `create index`.

## Hint 3

The word is `include`: `create index ... on orders (customer_id, placed_on) include (...)`. Put only the one missing column there.

## Solution

```sql
create index orders_chart
  on orders (customer_id, placed_on)   -- to search and to sort
  include (total);                     -- only carried along

select placed_on, total
from orders
where customer_id = 42
  and placed_on >= date '2026-01-01'
order by placed_on;
```

## Why it works

An index is a small sorted copy of some columns. When it holds everything that a query needs, it "covers" the query.

In PostgreSQL there is one more condition. An index entry doesn't say if the row is visible for you. PostgreSQL looks into the visibility map, a small list of pages where all rows are visible for everybody. `vacuum` keeps this list fresh. On a table with many changes and few vacuums, even an Index Only Scan opens the table often. `explain (analyze)` shows this as `Heap Fetches`.

SQL Server has `include` too. In EF Core, use `IncludeProperties`. Do this only for queries that run very often, because the index becomes bigger with each column.

## Try next

Add `address` to the `select` of the query and look at the plan. This is why `select *` almost never gets an Index Only Scan.
