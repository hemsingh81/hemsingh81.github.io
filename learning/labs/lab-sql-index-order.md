---
title: The index with the columns in the wrong order
kind: sql
topic: Data
level: Medium
minutes: 20
read: db-indexing, db-execution-plans
summary: See why the order of two columns in an index decides how much the database must read.
---

## Story

Nisha gets a call from Suresh, who is on call. The page "My orders" is slow, but the table has an index, and the plan even says that the index is used. So the team bought a bigger server. The page was still slow. Nisha looks closer. The index begins with the date and has the customer in second place. For one customer, PostgreSQL walks through the entries of all customers and keeps only a few. The index is used, but it is used badly. She wants to change the order of the columns and measure the result.

## Your task

1. The page asks for the orders of **one customer** since **a date**, newest first.
2. Change the index so that this query reads as little as possible. It needs both columns, in the right order.
3. The old index `ix_orders_date_customer` must be gone. Keep only one index besides the primary key.
4. The query must read fewer than 60 pages (a page is a block of 8 KB). Now it reads more than 100.

## Setup

```sql
create table orders (
  id          int primary key,
  customer_id int  not null,
  created_on  date not null,
  total       int  not null
);

insert into orders
select g,
       1 + (g * 7919) % 2500,
       date '2025-01-01' + (g % 700),
       100 + g % 900
from generate_series(1, 50000) g;

create index ix_orders_date_customer on orders (created_on, customer_id);
analyze orders;
```

## Starter

```sql
drop index ix_orders_date_customer;

-- The new index. Is this the best order of the columns?
create index ix_orders_customer_date on orders (created_on, customer_id);

-- The query of the page "My orders". Don't change it.
explain (analyze, buffers, costs off, timing off, summary off)
select id, created_on, total
from orders
where customer_id = 42
  and created_on >= date '2025-01-15'
order by created_on desc;
```

## Check

```js
const page = `select id, created_on, total from orders
  where customer_id = 42 and created_on >= date '2025-01-15' order by created_on desc`;
const pagesRead = async (text) => {
  const [row] = await q("explain (analyze, buffers, format json) " + text);
  let v = Object.values(row)[0];
  if (typeof v === "string") v = JSON.parse(v);
  return v[0].Plan["Shared Hit Blocks"] + v[0].Plan["Shared Read Blocks"];
};

test("The query of the page uses an index", async () => {
  ok(!(await plan(page)).includes("Seq Scan"), "PostgreSQL reads the complete table.");
});

test("The query reads fewer than 60 pages", async () => {
  const n = await pagesRead(page);
  ok(n < 60, `It reads ${n} pages of 8 KB. PostgreSQL still walks past the entries of other customers.`);
});

test("The index also helps when only the customer is given", async () => {
  const n = await pagesRead("select id, total from orders where customer_id = 77");
  ok(n < 60, `A search with only the customer reads ${n} pages.`);
});

test("The index also knows the date", async () => {
  const [r] = await q(`select count(*) as n from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = 'orders'::regclass and not i.indisprimary and a.attname = 'created_on'`);
  ok(Number(r.n) > 0, "The date isn't in the index, so PostgreSQL must read rows only to look at the date.");
});

test("The old index is gone and there is only one new index", async () => {
  const r = await q("select c.relname from pg_index i join pg_class c on c.oid = i.indexrelid where i.indrelid = 'orders'::regclass and not i.indisprimary");
  equal(r.length, 1, "Wrong number of indexes besides the primary key.");
  ok(r[0].relname !== "ix_orders_date_customer", "The old index is still there.");
});
```

## Hint 1

Think of a phone book sorted by city first, then by name. It is good for "all people in Pune". It is bad for "all people named Asha", because Asha is in every city.

## Hint 2

One column in the query has `=`. The other has `>=`. After an exact value, the matching entries are next to each other. After a range, they aren't.

## Hint 3

The rule: the column with `=` comes first, the column with the range or the sorting comes after it. Change only the text between the brackets.

## Solution

```sql
drop index ix_orders_date_customer;

-- Equal first, range second: all entries of one customer are together, sorted by date.
create index ix_orders_customer_date on orders (customer_id, created_on);

explain (analyze, buffers, costs off, timing off, summary off)
select id, created_on, total
from orders
where customer_id = 42
  and created_on >= date '2025-01-15'
order by created_on desc;
```

## Why it works

A two-column index is sorted by the first column, and only inside one value by the second. With the customer first, PostgreSQL jumps to customer 42 and reads some neighbouring entries, already in date order. With the date first, the entries of customer 42 are spread over hundreds of days, so it must pass all of them.

The lesson for a review: "it uses an index" isn't enough. Ask how many pages it reads. `explain (analyze, buffers)` tells you, and in SQL Server `set statistics io on` does the same. In EF Core the order in `HasIndex(o => new { o.CustomerId, o.CreatedOn })` is the order in the index. Such an index also serves searches by customer alone.

## Try next

Write `include (id, total)` at the end of the index. Now the index has all columns of the query, and PostgreSQL can use an "Index Only Scan". Watch the plan for this name. On a table that was just filled, it can still read the rows until a `vacuum` has run.
