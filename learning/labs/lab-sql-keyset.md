---
title: Page 1,000 without counting from the start
kind: sql
topic: Data
level: Hard
minutes: 25
read: perf-m05, sc-s3-c3, sa-m10
summary: Replace a big OFFSET with "give me the rows after this one", and lose no row when dates are equal.
---

## Story

Vivek has an API that gives orders to a partner, 20 at a time, newest first. The partner, Linda, reads all pages every night. Page 1 is quick. Page 1,000 is slow, because PostgreSQL must read 20,000 rows and throw 19,980 of them away. There is a second problem. While the partner reads, new orders arrive at the top. All rows move down, so some orders appear on two pages. Rahul has an idea: don't say "skip 19,980 rows". Say "give me the 20 rows after this order". The index for it is already there.

## Your task

The prepared statement `next_page` gets two values from the last row of the page before: `$1` is its `created_at`, and `$2` is its `id`.

1. Return the next 20 orders after this row. The sorting is `created_at desc, id desc`.
2. Many orders have the same `created_at`. None may be lost and none may come twice.
3. Remove `offset`. The query must read fewer than 60 pages of 8 KB, also deep in the list.

## Setup

```sql
create table orders (
  id         int primary key,
  created_at timestamp not null,
  total      int not null
);

-- Always 30 orders have the same time, as after an import
insert into orders
select g,
       timestamp '2026-01-01' + (g / 30) * interval '5 minutes',
       100 + g % 900
from generate_series(1, 50000) g;

create index ix_orders_created_id on orders (created_at, id);
analyze orders;
```

## Starter

```sql
-- $1 = created_at and $2 = id of the last row that the client has seen
prepare next_page (timestamp, int) as
select id, created_at, total
from orders
order by created_at desc, id desc
offset 19980          -- slow, and it doesn't use $1 and $2
limit 20;

-- The last row on page 999 is order 30021
execute next_page (timestamp '2026-01-04 11:20:00', 30021);
```

## Check

```js
const next = async (at, id) => q(`execute next_page (timestamp '${at}', ${id})`);
const at = async (id) => (await q(`select created_at::text as t from orders where id = ${id}`))[0].t;
const pagesRead = async (text) => {
  const [row] = await q("explain (analyze, buffers, format json) " + text);
  let v = Object.values(row)[0];
  if (typeof v === "string") v = JSON.parse(v);
  return v[0].Plan["Shared Hit Blocks"] + v[0].Plan["Shared Read Blocks"];
};
const down = (from, n) => Array.from({ length: n }, (_, i) => from - i);

test("After order 30021 come the next 20 orders", async () => {
  equal((await next(await at(30021), 30021)).map((r) => r.id), down(30020, 20), "The ids of page 1,000 are wrong.");
});

test("The answer depends on the row that you give", async () => {
  equal((await next(await at(5001), 5001)).map((r) => r.id), down(5000, 20), "The page after order 5001 is wrong.");
});

test("Five pages in a row have no gap and no double row", async () => {
  const got = [];
  let last = 40000;
  for (let i = 0; i < 5; i++) {
    const page = await next(await at(last), last);
    ok(page.length === 20, `Page ${i + 1} after order 40000 has ${page.length} rows. Think about orders with the same created_at.`);
    got.push(...page.map((r) => r.id));
    last = got[got.length - 1];
  }
  equal(got, down(39999, 100), "The five pages after order 40000 are wrong.");
});

test("A deep page reads fewer than 60 pages of 8 KB", async () => {
  const n = await pagesRead(`execute next_page (timestamp '${await at(2000)}', 2000)`);
  ok(n < 60, `It reads ${n}. PostgreSQL still walks over many rows before it finds yours.`);
});

test("A new order at the top doesn't move the page", async () => {
  const t = await at(20000);
  await q("insert into orders values (90000, '2027-01-01', 1)");
  const got = (await next(t, 20000)).map((r) => r.id);
  await q("delete from orders where id = 90000");
  equal(got, down(19999, 20), "The page after order 20000 changed when a new order arrived.");
});
```

## Hint 1

"After this row" in a list with the newest first means: older than this row. Which comparison with `$1` is that, and what happens to the orders with exactly the same time?

## Hint 2

Both columns belong together: first compare the time, and when it is equal, compare the id. PostgreSQL can compare two columns as one value: `(a, b) < (x, y)`.

## Hint 3

Put the condition between `from` and `order by`, with `created_at` and `id` on the left and the two parameters on the right. Then delete the `offset` line. An `or` gives the same rows, but PostgreSQL can't jump into the index with it.

## Solution

```sql
prepare next_page (timestamp, int) as
select id, created_at, total
from orders
where (created_at, id) < ($1, $2)     -- older, or the same time and a lower id
order by created_at desc, id desc
limit 20;

-- The last row on page 999 is order 30021
execute next_page (timestamp '2026-01-04 11:20:00', 30021);
```

## Why it works

The index is sorted by `(created_at, id)`. The pair comparison is one exact place in this list. PostgreSQL jumps to it and reads 20 neighbours, so page 1,000 costs the same as page 1. New rows at the top don't change what comes after your row. The `id` at the end makes the place unique, so equal times are no problem.

This is called keyset or cursor paging. In an API, put the two values together in one text, for example `next=...`, and give it to the client with each page. The price: you can't jump directly to page 500. For lists that people scroll and for exports, this is fine. For a small admin table with page numbers, `offset` is still good enough.

## Try next

Change the condition to `created_at < $1` only, and run. Watch the check with the five pages: orders with the same time are lost, and no error tells you.
