---
title: Tickets for the village theatre
kind: sql
topic: Data
level: Medium
minutes: 25
read: pbi-relationships
summary: A ticket has two dates, the day you buy it and the day of the show. The theatre wants to know when to open the ticket desk and when to heat the hall. Extend a calendar that ends too early, use it in two roles, and count the seats for each job without counting a seat twice in the total.
---

## Story

A village theatre plays in winter. The hall is cold, and wood for the oven must be ordered today. "December is almost empty," says somebody, and points at a table. "Only 5 seats!" But the table counts the day on which people *bought* their tickets. Nobody heats a hall for that.

And in January, the table shows nothing at all, although a big show is planned.

## Your task

Look first: `select * from tickets;` and `select max(day) from calendar;`. Each row in `tickets` has two dates, `sold_on` and `show_on`. The table `play_jobs` is a bridge: it says which jobs (light, sound, door) a play needs.

1. Create a view `full_calendar` with `day` and `year_month` (like `2026-12`). It must have every day of 2026 *and* 2027. Don't change the table `calendar`.
2. Create a view `by_month` with `year_month`, `seats_sold` and `seats_shown`: the seats by the day of sale, and the seats by the day of the show. Leave out months in which both are zero.
3. Create a view `sold_for_december` with `sold_in` and `seats`: for the shows in December 2026, in which months were the seats sold?
4. Create a view `seats_per_job` with `job` and `seats`: for how many seats does each job work? A play with two jobs counts for both.
5. Create a view `real_total` with one row and the column `seats`: all seats of plays that need at least one job, each seat counted once.

## Setup

```sql
create table calendar (day date primary key, year_month text not null);
insert into calendar
select d::date, to_char(d, 'YYYY-MM')
from generate_series(date '2026-01-01', date '2026-12-31', interval '1 day') d;

create table tickets (ticket_no int primary key, play text, sold_on date, show_on date, seats int);
insert into tickets values
  (1, 'The Goat',     '2026-10-03', '2026-11-20', 4),
  (2, 'The Goat',     '2026-10-10', '2026-11-20', 2),
  (3, 'Two Uncles',   '2026-10-17', '2026-12-05', 6),
  (4, 'Two Uncles',   '2026-10-24', '2026-12-05', 5),
  (5, 'Snow Night',   '2026-11-02', '2026-12-19', 8),
  (6, 'Snow Night',   '2026-11-07', '2026-12-19', 3),
  (7, 'Two Uncles',   '2026-11-14', '2026-12-05', 2),
  (8, 'The Long Tea', '2026-11-21', '2027-01-16', 7),
  (9, 'The Long Tea', '2026-11-28', '2027-01-16', 4),
  (10, 'Snow Night',  '2026-12-01', '2026-12-19', 2),
  (11, 'The Long Tea', '2026-12-04', '2027-01-16', 3);

create table play_jobs (play text, job text, primary key (play, job));
insert into play_jobs values
  ('The Goat', 'Door'), ('Two Uncles', 'Door'), ('Two Uncles', 'Light'),
  ('Snow Night', 'Light'), ('Snow Night', 'Sound'), ('The Long Tea', 'Door');
```

## Starter

```sql
-- Work here. This calendar still ends in December 2026.
create view full_calendar as
select day, year_month from calendar;

-- And this table uses only one of the two dates.
create view by_month as
select c.year_month, sum(t.seats) as seats_sold, sum(t.seats) as seats_shown
from tickets t join full_calendar c on c.day = t.sold_on
group by c.year_month;

select * from by_month order by year_month;
```

## Check

```js
test("The calendar has two full years", async () => {
  const r = await q("select count(*)::int as n, count(distinct day)::int as d, to_char(min(day), 'YYYY-MM-DD') as a, to_char(max(day), 'YYYY-MM-DD') as b from full_calendar");
  equal([r[0].n, r[0].d, r[0].a, r[0].b], [730, 730, "2026-01-01", "2027-12-31"], "Every day of both years, and each one only once.");
});

test("Each date has its own number", async () => {
  const r = await q("select year_month as m, coalesce(seats_sold, 0)::int as s, coalesce(seats_shown, 0)::int as w from by_month order by 1");
  equal(r.map((x) => `${x.m}: ${x.s} / ${x.w}`), ["2026-10: 17 / 0", "2026-11: 24 / 6", "2026-12: 5 / 26", "2027-01: 0 / 14"], "Count the sales by sold_on and the shows by show_on. January has shows, but no sales.");
});

test("When were the seats for December sold?", async () => {
  const r = await q("select sold_in as m, seats::int as n from sold_for_december order by 1");
  equal(r.map((x) => `${x.m}: ${x.n}`), ["2026-10: 11", "2026-11: 13", "2026-12: 2"], "You need the calendar twice in one query: once for the sale, and once for the show.");
});

test("Seats for each job", async () => {
  const r = await q("select job, seats::int as n from seats_per_job order by 1");
  equal(r.map((x) => `${x.job}: ${x.n}`), ["Door: 33", "Light: 26", "Sound: 13"], "Go over the bridge play_jobs.");
});

test("The real total counts each seat once", async () => {
  const r = await q("select seats::int as n from real_total");
  equal(r.map((x) => x.n), [46], "33 + 26 + 13 is 72. But some plays have two jobs. Don't add up the rows.");
});

test("The old calendar is still the same", async () => {
  const r = await q("select count(*)::int as n from calendar");
  equal(r[0].n, 365, "Don't insert anything into calendar. Build the longer one as a view.");
});
```

## Hint 1

You can make all days yourself: `generate_series(date '2026-01-01', date '2027-12-31', interval '1 day')`. The text for the month comes from `to_char(d, 'YYYY-MM')`.

## Hint 2

For `by_month`, first make two small tables with `with`: one is grouped by the month of the sale, and one by the month of the show. Then connect them with a `full join` on the month. An `inner join` would lose October and January.

## Hint 3

For `sold_for_december`, join `full_calendar` twice: `join full_calendar s on s.day = t.sold_on join full_calendar w on w.day = t.show_on`. Keep the rows where `w.year_month = '2026-12'`, and group by `s.year_month`. For `seats_per_job`, join `play_jobs` with `tickets` on `play`, and group by `job`. For `real_total`, ask only if there's a job: `where exists (select 1 from play_jobs j where j.play = t.play)`.

## Solution

```sql
drop view if exists by_month;
drop view if exists full_calendar;

create view full_calendar as
select d::date as day, to_char(d, 'YYYY-MM') as year_month
from generate_series(date '2026-01-01', date '2027-12-31', interval '1 day') d;

create view by_month as
with sold as (
  select c.year_month, sum(t.seats) as seats
  from tickets t join full_calendar c on c.day = t.sold_on group by c.year_month
), shown as (
  select c.year_month, sum(t.seats) as seats
  from tickets t join full_calendar c on c.day = t.show_on group by c.year_month
)
select coalesce(s.year_month, w.year_month) as year_month,
       coalesce(s.seats, 0) as seats_sold, coalesce(w.seats, 0) as seats_shown
from sold s full join shown w on w.year_month = s.year_month;

create view sold_for_december as
select s.year_month as sold_in, sum(t.seats) as seats
from tickets t
join full_calendar s on s.day = t.sold_on
join full_calendar w on w.day = t.show_on
where w.year_month = '2026-12'
group by s.year_month;

create view seats_per_job as
select j.job, sum(t.seats) as seats
from play_jobs j join tickets t on t.play = j.play
group by j.job;

create view real_total as
select sum(t.seats) as seats
from tickets t
where exists (select 1 from play_jobs j where j.play = t.play);

select * from by_month order by year_month;
```

## Why it works

The first table said 5 seats for December. That was right, for the *sale*. For the *shows*, it's 26 seats, more than in any other month. So the wood is needed in December, and the ticket desk needs more people in October and November.

In `sold_for_december`, the same calendar stands in the query twice, as `s` and as `w`. These are its two roles. In Power BI, you'd build a second calendar for that. For `by_month`, a dotted line and a measure with `USERELATIONSHIP` would be enough, because the two numbers only stand side by side.

And the jobs? *Two Uncles* and *Snow Night* need two jobs each. Their 26 seats are counted twice, and 46 and 26 make 72. The number for each job is right. Only the sum of the three numbers has no meaning.

## Try next

Use the old table `calendar` in place of `full_calendar` for the shows, with a `left join`. In which row do the 14 seats of January stand now? In Power BI, this row would have the name *(Blank)*.
