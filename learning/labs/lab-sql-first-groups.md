---
title: The tailor with an order that didn't exist
kind: sql
topic: Data
level: Easy
minutes: 20
read: sql-grouping
summary: Count the open orders of each tailor, also of the one who has none, and keep two tailors with the same name apart.
---

## Story

An urgent order comes in at four o'clock. Kavya wants to give it to the tailor with the least work, so she opens Neha's list. It says that Babu has one open order, just like Asha. So Kavya gives the order to Asha. At six, she sees Babu at the window. He's reading the newspaper for the second time. "One open order?" he says. "I've had none since the morning!" And there's a second strange line: Geeta seems to have three orders. But two people called Geeta work here, and one of them has just swept the floor because she had nothing to do.

## Your task

1. Run the starter. Compare it with the two tables: `select * from tailors;` and `select * from orders;`.
2. Repair the query, so that each tailor has a line of their own, also the two with the same name.
3. A tailor without open orders must show `open_orders` 0 and `hours` 0. Open means: the status is `cutting` or `stitching`.
4. Show the columns `id`, `tailor`, `open_orders` and `hours`. The tailor with the fewest hours comes first. If two are equal, the smaller `id` comes first.

## Setup

```sql
create table tailors (id int primary key, name text not null);
create table orders (
  id        int  primary key,
  tailor_id int  not null references tailors,
  garment   text not null,
  status    text not null,
  hours     int  not null                     -- how long the work takes
);

insert into tailors values
  (1, 'Shyam'), (2, 'Asha'), (3, 'Geeta'), (4, 'Babu'), (5, 'Geeta');
insert into orders values
  (301, 3, 'Blouse', 'stitching', 6),
  (302, 3, 'Kurta',  'cutting',   5),
  (303, 1, 'Suit',   'stitching', 10),
  (304, 1, 'Shirt',  'ready',     3),
  (305, 5, 'Suit',   'collected', 20),
  (306, 2, 'Blouse', 'cutting',   3),
  (307, 1, 'Kurta',  'cutting',   4);
```

## Starter

```sql
-- Work here
select t.name       as tailor,
       count(*)     as open_orders,
       sum(o.hours) as hours
from tailors t
left join orders o on o.tailor_id = t.id
                  and o.status in ('cutting', 'stitching')
group by t.name
order by hours;
```

## Check

```js
const line = (id) => rows.find((r) => Number(r.id) === id);

test("Each tailor has a line of their own", async () => {
  equal(rows.map((r) => Number(r.id)).sort((a, b) => a - b), [1, 2, 3, 4, 5], "There should be five lines, one for each tailor, with the column id.");
});

test("A tailor without open orders has 0 orders", async () => {
  ok(line(4) && line(5), "Babu (4) or the second Geeta (5) is missing.");
  equal([Number(line(4).open_orders), Number(line(5).open_orders)], [0, 0], "Babu and the second Geeta have no open order.");
});

test("Their hours are 0 and not empty", async () => {
  ok(line(4) && line(5), "Babu (4) or the second Geeta (5) is missing.");
  ok(line(4).hours !== null && line(5).hours !== null, "The hours are empty. A sum of nothing isn't 0 by itself.");
  equal([Number(line(4).hours), Number(line(5).hours)], [0, 0], "The hours of Babu and the second Geeta should be 0.");
});

test("Only open orders are counted", async () => {
  ok(line(1) && line(2) && line(3), "A tailor is missing.");
  equal([1, 2, 3].map((i) => line(i).tailor + " " + Number(line(i).open_orders) + " " + Number(line(i).hours)), ["Shyam 2 14", "Asha 1 3", "Geeta 2 11"], "The orders or the hours of a tailor aren't right yet.");
});

test("The tailor with the fewest hours comes first", async () => {
  equal(rows.map((r) => Number(r.id)), [4, 5, 2, 3, 1], "Sort by the hours, then by the id.");
});
```

## Hint 1

There are three mistakes. Look at them one after the other: What makes a pile? What is counted? What is the sum of nothing?

## Hint 2

After a `left join`, Babu has one row with empty order columns. `count(*)` counts this row. What can you count that is empty for him?

## Hint 3

Group by `t.id, t.name`. Count `o.id`. Put `coalesce(..., 0)` around the sum.

## Solution

```sql
select t.id,
       t.name                    as tailor,
       count(o.id)               as open_orders,   -- an empty id isn't counted
       coalesce(sum(o.hours), 0) as hours          -- the sum of nothing is empty
from tailors t
left join orders o on o.tailor_id = t.id
                  and o.status in ('cutting', 'stitching')
group by t.id, t.name                              -- the id makes the piles
order by hours, t.id;
```

## Why it works

A `left join` keeps Babu, with one row and an empty order. `count(*)` counts rows, so it says 1. `count(o.id)` leaves out empty fields, so it says 0.

`sum` works in the same way. It leaves out empty fields, and if nothing is left, the result is empty. `coalesce` makes a 0 out of it. This matters for the order, too: PostgreSQL puts empty values at the end, so the two free tailors stood last in the list.

Two people called Geeta fell into one pile, because the starter grouped by the name. The `id` makes a pile for each person.

One thing was right from the beginning: the test on the status stands behind `on`. In `where`, it would throw out everybody without an open order.

## Try next

Move the test on the status from `on` to `where`. Who disappears from the list, and why?
