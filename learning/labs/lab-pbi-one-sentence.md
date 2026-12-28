---
title: One sentence at six in the morning
kind: sql
topic: Data
level: Medium
minutes: 30
read: pbi-page
summary: Four stations rent out bicycles. Each morning at six, a driver gets one sentence and drives to one station. Write this sentence with SQL, and find the station that hides at the end of the list, because nobody could rent anything there.
---

## Story

A small company rents out bicycles at four stations: Park, River, Market and Tower. Every morning at six, a driver starts the van. There's time for *one* station before the city wakes up. There, the driver repairs what's broken.

Until now, the driver got a table with forty numbers. Yesterday, the van went to River, because the number for River was red. But the bicycles at River were fine.

Now the driver should get one sentence: *Drive to … first*.

## Your task

Look first: `select * from rentals order by day desc, station;`. There's one row for each day and station, with the number of rentals. The table `stations` has all four names. The last day is Sunday, 14 June 2026.

1. Create a view `by_station` with one row for *each* of the four stations: `station`, `this_week`, `last_week` and `difference`. *This week* means the last seven days in the table, 8 to 14 June. *Last week* means the seven days before. If there's nothing, show 0, and not an empty value.
2. Create a view `headline` with one row and one column, `sentence`. It says `Drive to X first`, with the station that has the smallest difference. If no station has a negative difference, it says `All stations are fine`.
3. Create a view `bars` with `station`, `difference` and `colour`: `orange` for less than last week, and `grey` for the others.

Don't write a date into the views. Take the last day from the table.

## Setup

```sql
create table stations (station text primary key);
insert into stations values ('Park'), ('River'), ('Market'), ('Tower');
create table rentals (
  day date not null, station text not null references stations, rentals int not null,
  primary key (day, station)
);
insert into rentals
select d::date, s.station,
       case s.station when 'Park' then 30 when 'River' then 18 when 'Market' then 40 else 25 end
       + extract(isodow from d)::int
       + case when d >= timestamp '2026-06-08' and s.station = 'Market' then 5
              when d >= timestamp '2026-06-08' and s.station = 'River' then -1 else 0 end
from generate_series(timestamp '2026-06-01', timestamp '2026-06-14', interval '1 day') as d
cross join stations s
where not (s.station = 'Tower' and d >= timestamp '2026-06-08');
```

## Starter

```sql
-- Work here. This view begins with the rentals. Count its rows!
create view by_station as
select station,
       sum(rentals) filter (where day >= '2026-06-08') as this_week,
       sum(rentals) filter (where day <  '2026-06-08') as last_week,
       sum(rentals) filter (where day >= '2026-06-08')
     - sum(rentals) filter (where day <  '2026-06-08') as difference
from rentals
group by station;

create view headline as
select 'Drive to ' || station || ' first' as sentence
from by_station
order by difference
limit 1;

select * from by_station;
select * from headline;
```

## Check

```js
test("All four stations are there, and nothing is empty", async () => {
  const r = await q("select station as s, this_week::int as a, last_week::int as b, difference::int as c from by_station order by station");
  equal(r.map((x) => `${x.s}: ${x.a}, ${x.b}, ${x.c}`), ["Market: 343, 308, 35", "Park: 238, 238, 0", "River: 147, 154, -7", "Tower: 0, 203, -203"], "Turn an empty sum into 0 with coalesce, before you subtract.");
});

test("One sentence for the driver", async () => {
  const r = await q("select sentence from headline");
  equal(r.map((x) => x.sentence), ["Drive to Tower first"], "Sort by the difference. The smallest one comes first.");
});

test("Only the problems are orange", async () => {
  const r = await q("select station as s, colour as c from bars order by station");
  equal(r.map((x) => `${x.s}: ${x.c}`), ["Market: grey", "Park: grey", "River: orange", "Tower: orange"], "Less than last week is orange. Exactly the same is grey.");
});

test("A station without any row is still in the list", async () => {
  await q("insert into stations values ('Harbour')");
  const r = await q("select station as s, this_week::int as a, last_week::int as b from by_station where station = 'Harbour'");
  await q("delete from stations where station = 'Harbour'");
  equal(r.map((x) => `${x.s}: ${x.a}, ${x.b}`), ["Harbour: 0, 0"], "Begin with the table stations, and join the rentals with a left join.");
});

test("On a good day, it says so", async () => {
  await q("create temp table keep as select * from rentals");
  await q("update rentals set rentals = 50");
  await q("insert into rentals select d::date, 'Tower', 50 from generate_series(timestamp '2026-06-08', timestamp '2026-06-14', interval '1 day') as d");
  const r = await q("select sentence from headline");
  await q("delete from rentals");
  await q("insert into rentals select * from keep");
  await q("drop table keep");
  equal(r.map((x) => x.sentence), ["All stations are fine"], "If no difference is negative, there must still be one row.");
});
```

## Hint 1

Begin with the list of the stations: `from stations s left join rentals r on r.station = s.station`. Then a station without any rental keeps its row.

## Hint 2

A sum over nothing is empty, and not 0. And *empty minus 175* is empty again. Write `coalesce(sum(…) filter (where …), 0)` for each of the two weeks.

## Hint 3

For the headline, `limit 1` alone isn't enough, because there's also a good day. Try `case when min(difference) < 0 then … else 'All stations are fine' end`. You get the name with a small query: `(select station from by_station order by difference, station limit 1)`.

## Solution

```sql
drop view if exists headline;
drop view if exists by_station;

create view by_station as
with t as (select max(day) as today from rentals),
w as (
  select s.station,
         coalesce(sum(r.rentals) filter (where r.day > t.today - 7), 0) as this_week,
         coalesce(sum(r.rentals) filter (where r.day > t.today - 14
                                           and r.day <= t.today - 7), 0) as last_week
  from stations s
  cross join t
  left join rentals r on r.station = s.station
  group by s.station
)
select station, this_week, last_week, this_week - last_week as difference
from w;

create view headline as
select case when min(difference) < 0
            then 'Drive to ' || (select station from by_station
                                 order by difference, station limit 1) || ' first'
            else 'All stations are fine' end as sentence
from by_station;

create view bars as
select station, difference,
       case when difference < 0 then 'orange' else 'grey' end as colour
from by_station;

select * from headline;
```

## Why it works

- **Tower was missing, and nobody noticed.** This week, there isn't one row for Tower. The lock of the whole station was broken. In the first query, its difference is empty, and an empty value is sorted to the end. So the biggest problem was the last one in the list.
- **`coalesce` turns *nothing* into 0.** Zero rentals is a number, and you can subtract from it. An empty value makes everything empty.
- **The list begins with the stations.** A station that never had a rental is in it, too. The sales only know what was sold. They don't know what's missing.
- **One sentence, one decision.** The driver doesn't need forty numbers at six in the morning. River is also a little orange, with 7 rentals less. That can wait.
- **The good day needs a sentence as well.** If the message is empty, nobody knows if all is well, or if the program has stopped.

## Try next

Add the reason to the sentence: *Drive to Tower first: no rentals since 7 June*. For a station with a smaller problem, write how many rentals are missing. Then think about this: when should the driver *not* go, although a number is negative? River had one rental less on each day. Is that a problem, or is it normal?
