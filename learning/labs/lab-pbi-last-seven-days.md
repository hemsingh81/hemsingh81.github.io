---
title: Only the last seven days
kind: sql
topic: Data
level: Medium
minutes: 35
read: pbi-refresh
summary: Three huts in the mountains report their guests each evening, and some of them report late. Build a nightly refresh that loads only the last seven days, counts no day twice, and may run again without any harm. Then let the board say which hut is silent.
---

## Story

A mountain club has three huts: Eagle, Lake and Forest. Each evening, somebody in the hut writes down how many guests slept there. All the numbers come into one table, the `book`.

In the valley, there's a big board beside the bus stop. It shows a copy of the book, and people decide there which way they walk. The copy is made at night.

A helper wrote the program for it. After a few days, the board said that Lake had 88 guests in one night. Lake has only 30 beds.

## Your task

Look first: `select * from book order by day desc, hut limit 12;`, and the same with `board`. The book goes until Sunday, 14 June 2026. The board has the same three columns: `day`, `hut` and `guests`.

1. Write the function `nightly()`. It loads the last seven days of the book into the board again. *The last seven days* end with the last day in the book, so today they're 8 to 14 June. Older days on the board stay as they are.
2. The function may run twice in one night. The second time, it must not change anything.
3. Create a view `silent` with one row for each hut: `hut`, `last_day` and `days_behind`. It says how many days the hut's last row is behind the last day in the whole *book*. A hut without any row is in the view, too, with empty values.

Don't write a date into your code.

## Setup

```sql
create table huts (hut text primary key);
insert into huts values ('Eagle'), ('Lake'), ('Forest');
create table book (
  day date not null, hut text not null references huts, guests int not null,
  primary key (day, hut)
);
insert into book
select d::date, h.hut,
       case h.hut when 'Eagle' then 12 when 'Lake' then 20 else 6 end + extract(day from d)::int % 5
from generate_series(timestamp '2026-05-18', timestamp '2026-06-14', interval '1 day') as d
cross join huts h
where not (h.hut = 'Forest' and d >= timestamp '2026-06-12');
create table board (day date not null, hut text not null, guests int not null);
insert into board select * from book where day <= date '2026-06-11';
-- After the last night, two things changed in the book.
update book set guests = 0 where hut = 'Lake' and day = date '2026-06-10';
delete from book where hut = 'Eagle' and day = date '2026-06-09';
```

## Starter

```sql
-- Work here. Run it, and look at the guests of Lake on one single day.
create or replace function nightly() returns void language sql as $$
  insert into board
  select * from book
  where day >= (select max(day) from book) - 7;
$$;

select nightly();

create or replace view silent as
select hut, max(day) as last_day, 0 as days_behind
from book
group by hut;

select day, hut, sum(guests) as guests, count(*) as how_often
from board group by day, hut order by day desc, hut limit 12;
select * from silent;
```

## Check

```js
const count = async (sql) => Number((await q(sql))[0].n);
const wrong = `select count(*)::int as n from (
  (select day, hut, guests from board where day > (select max(day) from book) - 7
   except all select day, hut, guests from book)
  union all
  (select day, hut, guests from book where day > (select max(day) from book) - 7
   except all select day, hut, guests from board)) x`;

test("After one night, the last seven days are the same as in the book", async () => {
  await q("select nightly()");
  equal(await count(wrong), 0, "Delete the seven days from the board first. Then insert them again.");
});

test("No hut has two rows for one day", async () => {
  await q("select nightly()");
  await q("select nightly()");
  equal(await count("select count(*)::int as n from (select day, hut from board group by day, hut having count(*) > 1) x"), 0, "The function must work twice in one night. And the days that you delete must be the days that you insert.");
});

test("Older days stay as they are", async () => {
  await q("update board set guests = 99 where hut = 'Eagle' and day = date '2026-06-07'");
  await q("select nightly()");
  const n = await count("select coalesce(sum(guests), 0)::int as n from board where hut = 'Eagle' and day = date '2026-06-07'");
  await q("delete from board where hut = 'Eagle' and day = date '2026-06-07'");
  await q("insert into board select * from book where hut = 'Eagle' and day = date '2026-06-07'");
  equal(n, 99, "7 June is the eighth day, counted back from 14 June. Look at the border: > or >=?");
});

test("A late report arrives on the board", async () => {
  await q("insert into book values (date '2026-06-12', 'Forest', 9)");
  await q("select nightly()");
  const r = await q("select guests::int as g from board where hut = 'Forest' and day = date '2026-06-12'");
  await q("delete from book where hut = 'Forest' and day = date '2026-06-12'");
  await q("select nightly()");
  equal(r.map((x) => x.g), [9], "Load all seven days again, and not only yesterday.");
});

test("The silent huts", async () => {
  await q("insert into huts values ('Snow')");
  const r = await q("select hut as h, last_day::text as d, days_behind::int as n from silent order by hut");
  await q("delete from huts where hut = 'Snow'");
  equal(r.map((x) => `${x.h}: ${x.d}, ${x.n}`), ["Eagle: 2026-06-14, 0", "Forest: 2026-06-11, 3", "Lake: 2026-06-14, 0", "Snow: null, null"], "Begin with the table huts, and use a left join. Compare with the last day of the whole book.");
});
```

## Hint 1

Seven days that end with the last day: `day > (select max(day) from book) - 7`. With `>=`, it's eight days.

## Hint 2

A function in SQL may have several commands, one after the other, each with a semicolon at the end. First `delete from board where …`, then `insert into board select * from book where …`. Both need the same border.

## Hint 3

For the view, begin with `from huts h left join book b on b.hut = h.hut`, and group by the hut. The days behind are `(select max(day) from book) - max(b.day)`.

## Solution

```sql
-- Repair the board first, because the starter filled it twice.
delete from board;
insert into board select * from book;

create or replace function nightly() returns void language sql as $$
  delete from board
  where day > (select max(day) from book) - 7;

  insert into board
  select * from book
  where day > (select max(day) from book) - 7;
$$;

select nightly();

drop view if exists silent;
create view silent as
select h.hut, max(b.day) as last_day,
       (select max(day) from book) - max(b.day) as days_behind
from huts h
left join book b on b.hut = h.hut
group by h.hut;

select * from silent;
```

## Why it works

- **First delete, then insert.** The seven days are thrown away and fetched again. So a changed number, a deleted row and a late report all arrive on the board. You don't have to find out what has changed.
- **It may run twice.** The second time, it deletes what the first time inserted. If the computer stops in the night, you simply start it again.
- **Both commands stand in one function.** They succeed together, or they fail together. So nobody at the bus stop sees an empty week.
- **The border is the same in both.** If you delete seven days and insert eight, the eighth day is there twice. That's how a hut with 30 beds gets 88 guests.
- **The old days are closed.** A correction from May never arrives. That's the price of being quick. You need a second way for it, for example a full refresh on the first of the month.
- **`silent` counts from the last day of the whole book.** Forest has been silent for three days. Perhaps it had no guests, and perhaps the telephone is broken. The table can't know it, and so somebody has to ask.

## Try next

Give the huts a new rule: write a 0 if nobody came. Then create a view `gaps` that lists each day and hut of the last seven days without any row. You need `generate_series` for the days, and a `cross join` with the huts. How many gaps do you find today?
