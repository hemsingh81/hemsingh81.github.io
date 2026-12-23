---
title: Three winners for each shop, and a fair rule for equal sales
kind: sql
topic: Data
level: Easy
minutes: 20
read: db-indexing, db-interview-tier1
summary: Show the best three products of every shop, and don't lose a product that sold exactly as much as another one.
---

## Story

Divya, the product manager, gives a small prize to the makers of the best three products in each shop. Rohan writes the query. He sorts by units and takes the first three rows. The list has only products from the two big shops, and nothing from Kochi. He repairs it quickly by hand. Then two makers call. In Pune, soap and oil both sold 40 units, but only one of them is on the list. "Who decided that?" they ask. Nobody did. The database simply took one of them. Divya now writes down a clear rule for equal sales, and Rohan needs a query that follows it.

## Your task

1. For each shop, return its best products with these columns: `shop`, `product`, `units`, `place`. `units` is the sum of all sales of this product in this shop.
2. Products with equal units share a place, and the next places are left out, as in sport: 1, 1, 3.
3. Show every product with place 1, 2 or 3. So a shop can have more than three rows when products are equal.
4. A shop with only two products shows two.

## Setup

```sql
create table sales (
  id      int generated always as identity primary key,
  shop    text not null,
  product text not null,
  units   int  not null
);

insert into sales (shop, product, units) values
  ('Pune',   'Tea',  50), ('Pune',   'Tea',  40),
  ('Pune',   'Rice', 70),
  ('Pune',   'Soap', 40),
  ('Pune',   'Oil',  25), ('Pune',   'Oil',  15),   -- 40 together, equal to soap
  ('Pune',   'Salt', 10),
  ('Jaipur', 'Tea',  60),
  ('Jaipur', 'Oil',  30), ('Jaipur', 'Oil',  30),   -- 60 together, equal to tea
  ('Jaipur', 'Rice', 30),
  ('Jaipur', 'Soap', 20),
  ('Kochi',  'Rice', 25),
  ('Kochi',  'Tea',  12);
```

## Starter

```sql
-- The sums are correct. But "limit 3" counts rows of the whole result,
-- so three products win in all shops together.
select shop, product,
       sum(units) as units,
       row_number() over (order by sum(units) desc) as place
from sales
group by shop, product
order by units desc
limit 3;
```

## Check

```js
const list = (shop) => rows.filter((r) => r.shop === shop)
  .map((r) => `${r.product} ${Number(r.units)} place ${Number(r.place)}`).sort();

test("Every shop is in the list, also the small one", async () => {
  equal([...new Set(rows.map((r) => r.shop))].sort(), ["Jaipur", "Kochi", "Pune"], "The shops in your result are wrong.");
});

test("A shop with two products shows both, with places 1 and 2", async () => {
  equal(list("Kochi"), ["Rice 25 place 1", "Tea 12 place 2"], "The rows of Kochi are wrong.");
});

test("Two products with equal sales on place 3 are both shown", async () => {
  equal(list("Pune"), ["Oil 40 place 3", "Rice 70 place 2", "Soap 40 place 3", "Tea 90 place 1"], "The rows of Pune are wrong.");
});

test("After two products on place 1 comes place 3, and nothing after it", async () => {
  equal(list("Jaipur"), ["Oil 60 place 1", "Rice 30 place 3", "Tea 60 place 1"], "The rows of Jaipur are wrong.");
});
```

## Hint 1

The places must start again at 1 for each shop. Look at the part `over (...)`: which word cuts the rows into groups, but keeps every row?

## Hint 2

`partition by shop` starts again for each shop. Then compare three functions for the units 60, 60, 30: `row_number()` gives 1, 2, 3. `rank()` gives 1, 1, 3. `dense_rank()` gives 1, 1, 2. Which one is Divya's rule?

## Hint 3

Remove `limit 3`. Put the query with `rank() over (partition by shop order by sum(units) desc) as place` inside `with ranked as ( ... )`, and filter outside with `where place <= 3`.

## Solution

```sql
with ranked as (
  select shop, product,
         sum(units) as units,
         rank() over (
           partition by shop           -- start again for each shop
           order by sum(units) desc    -- equal sums get the same place
         ) as place
  from sales
  group by shop, product
)
select shop, product, units, place
from ranked
where place <= 3
order by shop, place, product;
```

## Why it works

`limit` works on the final result, so it can't count for each shop. A window function can. It runs after `group by`, so it may use `sum(units)` directly.

The more important part is the rule for equal values. `row_number()` always gives different numbers. When two values are equal, the database may choose either order, and the choice can change from one run to the next. This is fine for a page with ten rows, but not for prizes, salaries or medals. So ask the business first: "What happens when two are equal?" Then choose the function. The questions "top 3 rows", "top 3 places" and "top 3 different values" have three different answers. SQL Server has the same three functions.

## Try next

Replace `rank()` with `dense_rank()` and look at Jaipur. Then try another way for each shop: a `lateral` query that ends with `fetch first 3 rows with ties`.
