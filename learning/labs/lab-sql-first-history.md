---
title: The bus ticket from March
kind: sql
topic: Data
level: Easy
minutes: 30
read: sql-history
summary: Raju's three buses have had several fares, but he remembers only the one of today. Build a table that knows the fare of each day, close a line, plan a new fare, and find out what eight school trips cost.
---

## Story

Raju has three bus lines. Radha, from the school office, wants to pay for eight school trips. Seven are over, and one is booked for January. The first one was in March. "What did line 1 cost then?" she asks. Raju looks at the sign in his bus. "Twenty-five." Radha looks at him. "That's what it costs **today**." Raju goes into his garage. He has never thrown away a sign. They're all there, and on the back of each one, he wrote the day on which he put it up.

## Your task

Look first: `select * from signs order by line_id, day;`, and then `select * from trips order by id;`.

1. Create a table `fares` with `line_id`, `fare`, `valid_from` and `valid_to`. The first day is included, and the end isn't.
2. Fill it from the signs. Each sign is one row. It ends on the day on which the next sign of the same line begins. The last sign of a line has no end yet.
3. Line 3 has stopped. Its fare was valid until the end of September, so `valid_to` is `2026-10-01`. Don't delete the row.
4. Line 1 will cost 30 rupees from `2027-01-01` on. Enter that now.
5. Create a view `trip_costs` with the columns `trip_id`, `day`, `line_id` and `fare`: each trip once, with the fare of its own day.
6. The table must refuse a second fare for the same line and the same first day, and an end that isn't later than the start.

## Setup

```sql
create table signs (
  line_id int  not null,
  fare    int  not null,
  day     date not null
);

insert into signs values
  (1, 20, '2026-01-01'),
  (1, 25, '2026-03-16'),
  (2, 15, '2026-01-01'),
  (2, 18, '2026-06-01'),
  (3, 30, '2026-01-01');

create table trips (
  id      int  primary key,
  day     date not null,
  line_id int  not null
);

insert into trips values
  (1, '2026-03-02', 1),
  (2, '2026-03-13', 2),
  (3, '2026-03-16', 1),
  (4, '2026-03-20', 1),
  (5, '2026-06-01', 2),
  (6, '2026-09-30', 3),
  (7, '2026-11-20', 1),
  (8, '2027-01-04', 1);
```

## Starter

```sql
-- Work here
create table fares (
  line_id    int  not null,
  fare       int  not null,
  valid_from date not null,
  valid_to   date
);

insert into fares (line_id, fare, valid_from)
select line_id, fare, day
from signs;

-- When does each fare end?
select * from fares order by line_id, valid_from;
```

## Check

```js
const d = (x) => x === null ? "open" : x instanceof Date ? x.toISOString().slice(0, 10) : String(x).slice(0, 10);
const list = async (line) => (await q(`select fare, valid_from, valid_to from fares where line_id = ${line} order by valid_from, fare`)).map((x) => `${x.fare}: ${d(x.valid_from)} to ${d(x.valid_to)}`);

test("Line 2 has two fares, and the first one ends when the second one begins", async () => {
  equal(await list(2), ["15: 2026-01-01 to 2026-06-01", "18: 2026-06-01 to open"], "The end of a fare is the first day of the next one. The last one is still open.");
});

test("Line 3 has stopped, and its row is still there", async () => {
  equal(await list(3), ["30: 2026-01-01 to 2026-10-01"], "The last day was 30 September. The end isn't included, so it's the day after.");
});

test("Line 1 has three fares, and the last one starts in January", async () => {
  equal(await list(1), ["20: 2026-01-01 to 2026-03-16", "25: 2026-03-16 to 2027-01-01", "30: 2027-01-01 to open"], "A new fare takes two steps: close the open row, then add a new one.");
});

test("Each trip stands in the view exactly once", async () => {
  const r = await q("select trip_id from trip_costs order by trip_id");
  equal(r.map((x) => x.trip_id), [1, 2, 3, 4, 5, 6, 7, 8], "A trip is there twice? Then it meets two fares. A trip is missing? Then it meets none.");
});

test("Each trip has the fare of its own day", async () => {
  const r = await q("select trip_id, fare from trip_costs order by trip_id, fare");
  equal(r.map((x) => `${x.trip_id}: ${x.fare}`), ["1: 20", "2: 15", "3: 25", "4: 25", "5: 18", "6: 30", "7: 25", "8: 30"], "Look at trips 3 and 5. They were on the day of the change, so the new fare counts.");
});

test("Nonsense is refused", async () => {
  ok(await fails("insert into fares (line_id, fare, valid_from) values (1, 22, '2026-03-16')"), "Now line 1 has two fares that begin on 16 March. Which two columns together name one row?");
  ok(await fails("insert into fares (line_id, fare, valid_from, valid_to) values (4, 10, '2026-05-01', '2026-04-01')"), "This fare ends before it begins. Which rule compares two columns of a row?");
});
```

## Hint 1

`LEAD` looks at the next row: `lead(day) over (partition by line_id order by day)`. For each sign, that's the day of the next sign of the same line. For the last one, it's empty. That's exactly what `valid_to` needs.

## Hint 2

For the new fare of line 1, you need two steps. First `update fares set valid_to = '2027-01-01' where line_id = 1 and valid_to is null;`. Then insert the new row with the same date as its first day.

## Hint 3

In the view, join the trips with the fares. The `on` needs three conditions: the line is the same, `valid_from <= day`, and `(valid_to > day or valid_to is null)`. Don't use `between`. It takes both ends, so trip 3 would have two fares.

## Solution

```sql
create table fares (
  line_id    int  not null,
  fare       int  not null check (fare > 0),
  valid_from date not null,
  valid_to   date,
  primary key (line_id, valid_from),
  check (valid_to > valid_from)
);

-- each sign ends when the next one begins
insert into fares (line_id, fare, valid_from, valid_to)
select line_id, fare, day,
       lead(day) over (partition by line_id order by day)
from signs;

-- line 3 has stopped
update fares set valid_to = '2026-10-01'
where line_id = 3 and valid_to is null;

-- a new fare for line 1: close and open
begin;
update fares set valid_to = '2027-01-01'
where line_id = 1 and valid_to is null;
insert into fares (line_id, fare, valid_from, valid_to)
values (1, 30, '2027-01-01', null);
commit;

create view trip_costs as
select t.id as trip_id, t.day, t.line_id, f.fare
from trips t
join fares f on f.line_id = t.line_id
            and f.valid_from <= t.day
            and (f.valid_to > t.day or f.valid_to is null);

select * from trip_costs order by trip_id;
```

## Why it works

The sign in the bus is like an `UPDATE`: you see only the newest fare. The garage has all the signs, and each one has a day on its back. A value and its time, that's a history.

One row is now one fare of one line for one period. The end of a row is the first day on which it's no longer true. So trip 3, on the day of the change, meets only the new fare. There's no day with two fares, and no day without one.

And trip 8 is in the future. It still has the right fare, because the table doesn't ask what's true now. It asks what's true on the day of the trip.

## Try next

Raju makes a mistake and adds a fare of 27 for line 2, from `2026-11-01` on, without closing the old row. Do it, and look at your view with a new trip on `2026-11-10`. How many rows does the trip have now? Which rule from the chapter would have stopped him?
