---
title: Find a product inside JSON
kind: sql
topic: Data
level: Medium
minutes: 25
read: db-postgres-scale, db-interview-tier2
summary: Search a list inside a jsonb column with a GIN index, and find it at every position.
---

## Story

Amit's service saves each order as one JSON document in PostgreSQL. This was easy in the beginning. Now there is a problem with one kind of tea, the product `TEA-88`, and the company must call back all boxes. Kavya from support needs every order with this product, today. Amit's quick query looks only at the first item of each order, so it misses orders where the tea is the second or third item. It is also slow, because PostgreSQL opens every document. A missed order means a customer who drinks bad tea, so the answer must be complete.

## Your task

1. Repair the view `orders_to_call_back`: it must return the `id` of every order that has the product `TEA-88` at **any** position in `items`.
2. Create a GIN index on the column `doc`. (GIN is an index with many entries for one row, one for each value inside the document.)
3. The view must use this index, so write the condition with the operator `@>` ("contains").

## Setup

```sql
create table orders (
  id  int primary key,
  doc jsonb not null
);

insert into orders
select g,
       jsonb_build_object(
         'customer', 'C-' || (g % 5000),
         'city', (array['Pune', 'Delhi', 'Jaipur'])[1 + g % 3],
         'items', jsonb_build_array(
           jsonb_build_object('sku', 'BOX-' || (g % 400), 'qty', 1 + g % 3),
           jsonb_build_object('sku', case when g % 1500 = 7 then 'TEA-88' else 'CUP-' || (g % 300) end, 'qty', 2)
         ))
from generate_series(1, 30000) g;

-- Here the tea is the first or the third item
update orders set doc = jsonb_set(doc, '{items,0,sku}', '"TEA-88"') where id in (100, 200);
update orders set doc = jsonb_insert(doc, '{items,2}', '{"sku": "TEA-88", "qty": 4}') where id = 300;
-- This one is a different thing: the text is in a note, not in the items
update orders set doc = doc || '{"note": "no TEA-88 please"}' where id = 400;

analyze orders;
```

## Starter

```sql
-- 1. Your index goes here.

-- 2. This looks only at the first item, and it reads every document.
create view orders_to_call_back as
select id
from orders
where doc -> 'items' -> 0 ->> 'sku' = 'TEA-88';

select * from orders_to_call_back order by id;
```

## Check

```js
const found = async () => (await q("select distinct id from orders_to_call_back order by id")).map((r) => r.id);

test("Every order with the tea is found, at any position", async () => {
  const want = (await q(`select distinct o.id from orders o, jsonb_array_elements(o.doc -> 'items') i
    where i ->> 'sku' = 'TEA-88' order by 1`)).map((r) => r.id);
  const got = await found();
  const missing = want.filter((x) => !got.includes(x));
  ok(!missing.length, `${missing.length} orders are missing, for example order ${missing[0]}.`);
  equal(got, want, "There are orders in the list that don't have the tea.");
});

test("A note with the text TEA-88 isn't an order with the tea", async () => {
  const got = await found();
  ok(got.length > 0 && !got.includes(400), "Order 400 only has the text in a note, or your view is empty.");
});

test("There is a GIN index on orders", async () => {
  const r = await q(`select 1 from pg_index i join pg_class c on c.oid = i.indexrelid join pg_am a on a.oid = c.relam
    where i.indrelid = 'orders'::regclass and a.amname = 'gin'`);
  ok(r.length > 0, "I can't find a GIN index on the table orders.");
});

test("The view uses the index and doesn't open every document", async () => {
  ok(!(await plan("select * from orders_to_call_back")).includes("Seq Scan"), "PostgreSQL still reads all orders. The condition and the index must fit together.");
});

test("A new order with the tea appears at once", async () => {
  await q(`insert into orders values (90000, '{"customer": "C-1", "items": [{"sku": "CUP-1", "qty": 1}, {"sku": "TEA-88", "qty": 9}]}')`);
  ok((await found()).includes(90000), "The new order 90000 isn't in the list.");
});
```

## Hint 1

`-> 0` means "the first item". You need "one of the items". The operator `@>` asks: does the document on the left contain the small document on the right?

## Hint 2

Write the small document with the same shape as the big one: an object with `items`, which is a list, with one object, which has a `sku`. Other fields such as `qty` aren't necessary.

## Hint 3

The index: `create index ... on orders using gin (doc)`. The condition begins with the bare column: `where doc @> '...'`. If you write `doc -> 'items' @> ...`, the index on `doc` doesn't fit.

## Solution

```sql
-- jsonb_path_ops is smaller than the normal kind and is made for @>
create index ix_orders_doc on orders using gin (doc jsonb_path_ops);

create view orders_to_call_back as
select id
from orders
where doc @> '{"items": [{"sku": "TEA-88"}]}';   -- in any item

select * from orders_to_call_back order by id;
```

## Why it works

A normal B-tree has one entry for each row. A GIN index has one entry for each value in the document, with a list of the rows that have it. So PostgreSQL finds the entry for "items, sku, TEA-88" and gets the rows directly. The operator `@>` doesn't care about the position in a list, so the answer is also complete.

With Npgsql and EF Core you can write `EF.Functions.JsonContains(...)`, and it becomes `@>`. GIN has a price: each insert writes many entries. When you always search by one simple field, a B-tree on this expression is smaller. When a field is used in most queries, make it a real column. JSON is good for the parts that change often.

## Try next

Search for orders that have the tea with `qty` 4: add the field to the small document. Then create a B-tree index on `(doc ->> 'city')` and compare the plan of a search by city.
