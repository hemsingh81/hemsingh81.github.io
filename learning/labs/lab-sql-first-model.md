---
title: The cake that has no column
kind: sql
topic: Data
level: Easy
minutes: 30
read: sql-modelling
summary: A small bakery has room for three cakes in each order, and then somebody wants a fourth. Build the two tables that have room for all of them.
---

## Story

Lata bakes cakes at home. Her nephew once made a table for her orders, and it has room for three cakes: `cake1_id`, `cake2_id`, `cake3_id`. That was enough for two years. Now Usha is on the phone. Her family is coming on Sunday, and she wants four different cakes. Lata scrolls to the right. There's no fourth column. "Can I write the nut cake into the field for the day?" she asks. Please don't let her do that!

## Your task

Look first: `select * from cake_notebook order by id;` and `select * from cakes;`.

1. Create the table `orders` with `id`, `customer_id` and `for_day`. One row is one order.
2. Create the table `order_cakes` with `order_id`, `cake_id` and `pieces`. One row is one kind of cake in one order.
3. Move all orders and all cakes from `cake_notebook` into the new tables. Empty places in the notebook must not become rows.
4. Add Usha's fourth cake: 1 nut cake (cake 4) for order 3.
5. The tables must refuse nonsense: an order without a customer or without a day, a customer or a cake that doesn't exist, the same cake twice in one order, and 0 pieces.

## Setup

```sql
create table customers (
  id   int  primary key,
  name text not null
);

create table cakes (
  id   int  primary key,
  name text not null unique
);

create table cake_notebook (
  id          int primary key,
  customer_id int,
  for_day     date,
  cake1_id    int, pieces1 int,
  cake2_id    int, pieces2 int,
  cake3_id    int, pieces3 int
);

insert into customers values (1, 'Raju'), (2, 'Geeta'), (3, 'Usha');

insert into cakes values
  (1, 'Carrot cake'), (2, 'Lemon cake'), (3, 'Chocolate cake'), (4, 'Nut cake');

insert into cake_notebook values
  (1, 1, '2026-12-05', 1, 2, 3,    1,    null, null),
  (2, 2, '2026-12-05', 2, 1, null, null, null, null),
  (3, 3, '2026-12-06', 1, 1, 2,    2,    3,    1),
  (4, 1, '2026-12-06', 3, 3, 1,    1,    null, null);
```

## Starter

```sql
-- Work here
create table orders (
  id          int,
  customer_id int,
  for_day     date
);

create table order_cakes (
  order_id int,
  cake_id  int,
  pieces   int
);

insert into orders
select id, customer_id, for_day from cake_notebook;

-- only the first cake of each order
insert into order_cakes
select id, cake1_id, pieces1 from cake_notebook;

select * from order_cakes order by order_id, cake_id;
```

## Check

```js
test("All four orders have moved", async () => {
  const r = await q("select id, customer_id, for_day::text as d from orders order by id");
  equal(r.map((x) => `${x.id} ${x.customer_id} ${x.d}`), ["1 1 2026-12-05", "2 2 2026-12-05", "3 3 2026-12-06", "4 1 2026-12-06"], "One row for each order in the notebook, with its customer and its day.");
});

test("Every cake has its own row, also Usha's fourth one", async () => {
  const r = await q("select order_id, cake_id, pieces from order_cakes order by order_id, cake_id");
  equal(r.map((x) => `${x.order_id}-${x.cake_id}: ${x.pieces}`), ["1-1: 2", "1-3: 1", "2-2: 1", "3-1: 1", "3-2: 2", "3-3: 1", "3-4: 1", "4-1: 1", "4-3: 3"], "Nine rows. The second and the third cake must move, too, and empty places must stay behind.");
});

test("The same cake can't be in one order twice", async () => {
  ok(await fails("insert into order_cakes (order_id, cake_id, pieces) values (1, 1, 5)"), "Order 1 has carrot cake already. Which two columns together name one row?");
});

test("A cake or an order that doesn't exist is refused", async () => {
  ok(await fails("insert into order_cakes (order_id, cake_id, pieces) values (1, 99, 1)"), "Cake 99 doesn't exist. What makes a column point to another table?");
  ok(await fails("insert into order_cakes (order_id, cake_id, pieces) values (99, 1, 1)"), "Order 99 doesn't exist. The link to the order needs a rule, too.");
});

test("Zero pieces are refused", async () => {
  ok(await fails("insert into order_cakes (order_id, cake_id, pieces) values (2, 1, 0)"), "Nobody orders 0 cakes. Which rule looks at a value?");
  ok(await fails("insert into order_cakes (order_id, cake_id, pieces) values (2, 3, null)"), "The number of pieces is empty, and the row got in.");
});

test("An order needs a day, and a customer who exists", async () => {
  ok(await fails("insert into orders (id, customer_id, for_day) values (90, null, '2026-12-07')"), "Who pays for an order without a customer?");
  ok(await fails("insert into orders (id, customer_id, for_day) values (91, 77, '2026-12-07')"), "Customer 77 doesn't exist.");
  ok(await fails("insert into orders (id, customer_id, for_day) values (92, 1, null)"), "Without a day, Lata doesn't know when to bake.");
});
```

## Hint 1

Ask in both directions. Can one order have several cakes? Can one cake be in several orders? Two times yes means a table in the middle, and its key is made of both numbers.

## Hint 2

The rules stand beside the columns: `not null`, `references cakes (id)`, `check (pieces > 0)`. A key of two columns gets a line of its own at the end: `primary key (order_id, cake_id)`. And `orders` needs a primary key before another table can point to it.

## Hint 3

Move the cakes with three inserts, one for each pair of columns. The second one takes `cake2_id` and `pieces2`, and only the rows `where cake2_id is not null`. At the end, there's one more insert for the nut cake.

## Solution

```sql
create table orders (
  id          int  primary key,
  customer_id int  not null references customers (id),
  for_day     date not null
);

create table order_cakes (
  order_id int not null references orders (id),
  cake_id  int not null references cakes (id),
  pieces   int not null check (pieces > 0),
  primary key (order_id, cake_id)
);

insert into orders (id, customer_id, for_day)
select id, customer_id, for_day from cake_notebook;

insert into order_cakes (order_id, cake_id, pieces)
select id, cake1_id, pieces1 from cake_notebook where cake1_id is not null;

insert into order_cakes (order_id, cake_id, pieces)
select id, cake2_id, pieces2 from cake_notebook where cake2_id is not null;

insert into order_cakes (order_id, cake_id, pieces)
select id, cake3_id, pieces3 from cake_notebook where cake3_id is not null;

-- the cake that had no column
insert into order_cakes (order_id, cake_id, pieces) values (3, 4, 1);

-- what must Lata bake for Sunday?
select k.name, sum(oc.pieces) as pieces
from order_cakes oc
join orders o on o.id = oc.order_id
join cakes k  on k.id = oc.cake_id
where o.for_day = '2026-12-06'
group by k.id, k.name
order by k.id;
```

## Why it works

In the notebook, each new cake needed a new column. In `order_cakes`, it needs a new **row**, and there's always room for one more row. An order with ten cakes looks the same as an order with one.

The number of pieces belongs neither to the order nor to the cake. It belongs to the pair, so it stands in the middle table. The key is made of the same pair. That's why the same cake can't be in one order twice: you change the number of pieces instead.

And look at the last query. "What must I bake for Sunday?" was a hard question before, with three columns to search. Now it's a join and a sum.

## Try next

Lata wants to save what a cake cost on the day of the order. In which table does the price belong, and why isn't it enough to have it in `cakes`? Add the column with `alter table`.
