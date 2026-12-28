---
title: How full are the boats?
kind: sql
topic: Data
level: Medium
minutes: 25
read: pbi-measures
summary: Three boats carry people across a river. Some passengers haven't been counted yet, and one boat has no seats for passengers. Work out how full the boats are, without an average of averages, without a division by zero, and with the same trips above and below the line.
---

## Story

Three boats carry people across a wide river, and a fourth one only carries stones. The town wants to know: "How full are our boats?" If they're nearly full, it buys a new one.

A helper has counted the passengers, trip by trip. But for some trips, the paper isn't back yet. Somebody has already worked out a number, and it says that the boats are only 37 percent full. The people who stand on the boats every morning don't believe it.

## Your task

Look first: `select * from trips order by trip_no;`. In `passengers`, an empty value means: not counted yet. A zero means: counted, and nobody was on the boat.

1. Create a view `trip_groups` with all the columns of `trips` and one more, `boat_size`: `1 Small` below 20 seats, `2 Middle` from 20 to 49 seats, and `3 Big` from 50 seats. This is the job of a calculated column.
2. Create a view `boat_fill` with `boat`, `passengers`, `seats` and `percent`. Use only the trips that have been counted. `percent` is 100 times the passengers, divided by the seats. First add up, then divide. Round `percent` to one digit. The boat *Stone* has no seats: its `percent` must be empty, and the query mustn't stop with an error.
3. Create a view `fleet_fill` with one row and the column `percent`, for all the counted trips together, with one digit.
4. Create a view `size_fill` with `boat_size`, `counted_trips` and `percent`, with the same rules.
5. Create a view `open_trips` with `boat` and `trips`: how many trips of each boat haven't been counted yet? Leave out boats without open trips.

## Setup

```sql
create table trips (trip_no int primary key, boat text, seats int not null, passengers int);
insert into trips values
  (1, 'Duck', 12, 12), (2, 'Duck', 12, 11), (3, 'Duck', 12, 12), (4, 'Duck', 12, null),
  (5, 'Lotus', 40, 30), (6, 'Lotus', 40, 34), (7, 'Lotus', 40, null), (8, 'Lotus', 40, 0),
  (9, 'Big Sister', 80, 44), (10, 'Big Sister', 80, 52), (11, 'Big Sister', 80, null), (12, 'Big Sister', 80, null),
  (13, 'Stone', 0, 0), (14, 'Stone', 0, 0);
```

## Starter

```sql
-- Work here. Two things are wrong in this view.
-- Seats of trips that nobody has counted are below the line, and Stone is left out.
create view boat_fill as
select boat, sum(passengers) as passengers, sum(seats) as seats,
       round(100.0 * sum(passengers) / sum(seats), 1) as percent
from trips
where seats > 0
group by boat;

select * from boat_fill order by boat;
```

## Check

```js
test("Every trip has a group", async () => {
  const r = await q("select boat_size as g, count(*)::int as n, count(passengers)::int as c from trip_groups group by 1 order by 1");
  equal(r.map((x) => `${x.g}: ${x.n} / ${x.c}`), ["1 Small: 6 / 5", "2 Middle: 4 / 3", "3 Big: 4 / 2"], "Use case when. The order of the lines is important. Keep all 14 trips.");
});

test("Each boat: the same trips above and below", async () => {
  const r = await q("select boat as b, passengers::int as p, seats::int as s, percent::float8 as c from boat_fill where boat <> 'Stone' order by 1");
  equal(r.map((x) => `${x.b}: ${x.p} / ${x.s} = ${x.c}`), ["Big Sister: 96 / 160 = 60", "Duck: 35 / 36 = 97.2", "Lotus: 64 / 120 = 53.3"], "Leave out the seats of trips without a count. The trip with zero passengers was counted.");
});

test("A boat without seats has an empty result", async () => {
  const r = await q("select percent from boat_fill where boat = 'Stone'");
  equal([r.length, r.length ? r[0].percent : "no row"], [1, null], "Stone must be in the list, with an empty percent. Think of nullif.");
});

test("The whole fleet", async () => {
  const r = await q("select percent::float8 as c from fleet_fill");
  equal(r.map((x) => x.c), [61.7], "195 passengers on 316 seats. If you have 70.2, you've taken the average of the averages.");
});

test("The fill for each size", async () => {
  const r = await q("select boat_size as g, counted_trips::int as n, percent::float8 as c from size_fill order by 1");
  equal(r.map((x) => `${x.g}: ${x.n}, ${x.c}`), ["1 Small: 5, 97.2", "2 Middle: 3, 53.3", "3 Big: 2, 60"], "Use trip_groups. The two trips of Stone were counted, too.");
});

test("What is still open", async () => {
  const r = await q("select boat as b, trips::int as n from open_trips order by 1");
  equal(r.map((x) => `${x.b}: ${x.n}`), ["Big Sister: 2", "Duck: 1", "Lotus: 1"], "Count the rows where passengers is empty.");
});
```

## Hint 1

`case when seats < 20 then '1 Small' when seats < 50 then '2 Middle' else '3 Big' end` goes from top to bottom and takes the first line that's true, like `SWITCH(TRUE(), …)` in DAX.

## Hint 2

Leave out the open trips with `where passengers is not null`. Then the same trips stand above and below the line. For the division, use `nullif(sum(seats), 0)`. It turns a zero into an empty value, and the result is empty, too. Write `100.0` and not `100`. With whole numbers only, SQL cuts off the digits after the point.

## Hint 3

For `fleet_fill`, start with the table `trips` again. Don't use the percent numbers of `boat_fill`. If you've changed a view, drop the old one first: `drop view if exists boat_fill;`.

## Solution

```sql
drop view if exists boat_fill;

create view trip_groups as
select trip_no, boat, seats, passengers,
       case when seats < 20 then '1 Small'
            when seats < 50 then '2 Middle'
            else '3 Big' end as boat_size
from trips;

create view boat_fill as
select boat, sum(passengers) as passengers, sum(seats) as seats,
       round(100.0 * sum(passengers) / nullif(sum(seats), 0), 1) as percent
from trips
where passengers is not null
group by boat;

create view fleet_fill as
select round(100.0 * sum(passengers) / nullif(sum(seats), 0), 1) as percent
from trips
where passengers is not null;

create view size_fill as
select boat_size, count(*) as counted_trips,
       round(100.0 * sum(passengers) / nullif(sum(seats), 0), 1) as percent
from trip_groups
where passengers is not null
group by boat_size;

create view open_trips as
select boat, count(*) as trips
from trips
where passengers is null
group by boat;

select * from boat_fill order by boat;
```

## Why it works

The number on the paper was too low, because the seats of *all* the trips stood below the line, and the passengers of the *counted* ones above it. In the chapter, it was the other way round, and the number was too high. The question is the same: do the same rows count above and below?

The trip with zero passengers stays in. Somebody has counted it, and the boat was really empty. A trip without a count is something else. We just don't know it.

For the whole fleet, the answer is 61.7 percent. The average of the three boats would be 70.2, because the small *Duck* with 12 seats would count as much as the *Big Sister* with 80. And *Stone* has no percent at all. Zero percent would mean that nobody wanted to go with it.

## Try next

Work out the average of the three percent numbers with `select avg(percent) from boat_fill;`. Why does *Stone* not make it smaller? And what happens if you write a zero for *Stone* in place of the empty value? In DAX, `DIVIDE` with a third value of 0 would do exactly that.
