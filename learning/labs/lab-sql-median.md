---
title: 26 hours became 2
kind: sql
topic: Data
level: Medium
minutes: 25
read: sre-slos, de-elt-medallion
summary: Calculate the typical and the slow delivery time for each city from the real parcels, not from daily averages.
---

## Story

Pankaj from support says that parcels to Kochi are slow. The report says the opposite: 2.5 hours, the best city of all. Nisha looks at one parcel. It needed one day and two hours, but the report counts it as 2 hours. This is the first fault. The second one is harder to see. The report first calculates a value for each day and then the average of these days. A quiet day with one parcel counts as much as a day with ten. And the third one: Surat isn't in the report at all, because no parcel has arrived there yet. Nobody asked about Surat.

## Your task

Return one row for each city in `parcels`, with these columns:

1. `delivered`: number of parcels that arrived. `still_open`: number of parcels that are still on their way.
2. `median_hours`: the median of the delivery time in hours, from **all** delivered parcels of the city. A day has 24 hours.
3. `p95_hours`: 95% of the delivered parcels needed this time or less.
4. A city without a delivered parcel is in the list too, with NULL for both times.

## Setup

```sql
create table parcels (
  id           int generated always as identity primary key,
  city         text      not null,
  sent_at      timestamp not null,
  delivered_at timestamp             -- NULL means: still on its way
);

-- Kochi: 21 parcels. Many need more than a day.
insert into parcels (city, sent_at, delivered_at)
select 'Kochi', t, t + hours * interval '1 hour'
from (
  select timestamp '2026-05-04 08:00' + ((n - 1) / 10) * interval '1 day' as t,
         (array[26,27,26,28,25,30,26,27,29,26,  25,24,28,27,26,31,26,25,50,72,  3])[n] as hours
  from generate_series(1, 21) as n
) as k;

-- Pune: 21 parcels, all quick, but one had bad luck.
insert into parcels (city, sent_at, delivered_at)
select 'Pune', t, t + hours * interval '1 hour'
from (
  select timestamp '2026-05-04 08:00' + ((n - 1) / 10) * interval '1 day' as t,
         (array[6,7,8,6,9,7,8,10,7,8,  9,8,7,6,8,12,20,8,9,11,  60])[n] as hours
  from generate_series(1, 21) as n
) as p;

insert into parcels (city, sent_at, delivered_at) values
  ('Kochi', '2026-05-06 09:00', null), ('Kochi', '2026-05-06 09:30', null),
  ('Surat', '2026-05-04 08:00', null), ('Surat', '2026-05-04 11:00', null), ('Surat', '2026-05-05 08:00', null);
```

## Starter

```sql
-- One value for each day first, then the average of the days.
-- The column still_open is missing.
with per_day as (
  select city,
         sent_at::date as day,
         count(*) as delivered,
         percentile_cont(0.5)  within group (order by extract(hour from delivered_at - sent_at)) as median,
         percentile_cont(0.95) within group (order by extract(hour from delivered_at - sent_at)) as p95
  from parcels
  where delivered_at is not null
  group by city, sent_at::date
)
select city,
       sum(delivered)               as delivered,
       round(avg(median)::numeric, 1) as median_hours,
       round(avg(p95)::numeric, 1)    as p95_hours
from per_day
group by city
order by city;
```

## Check

```js
const num = (v) => (v == null ? null : Math.round(Number(v) * 10) / 10);
const line = (city, ...cols) => {
  const r = rows.filter((x) => x.city === city);
  equal(r.length, 1, `Number of rows for ${city}.`);
  return cols.map((c) => num(r[0][c]));
};

test("A parcel of one day and two hours counts as 26 hours", async () => {
  equal(line("Kochi", "median_hours"), [26], "The median of Kochi.");
});

test("One unlucky parcel doesn't change the typical time", async () => {
  equal(line("Pune", "median_hours"), [8], "The median of Pune.");
});

test("The slow end is calculated from all parcels of the city", async () => {
  equal([line("Kochi", "p95_hours"), line("Pune", "p95_hours")], [[50], [20]], "p95_hours of Kochi and Pune.");
});

test("Parcels on their way are counted, but not as delivered", async () => {
  equal([line("Kochi", "delivered", "still_open"), line("Pune", "delivered", "still_open")], [[21, 2], [21, 0]], "delivered and still_open of Kochi and Pune.");
});

test("A city where nothing has arrived is in the list", async () => {
  equal(line("Surat", "delivered", "still_open", "median_hours", "p95_hours"), [0, 3, null, null], "Surat: delivered, still_open, median_hours, p95_hours.");
});
```

## Hint 1

`extract(hour from ...)` reads only the hour field of the interval "1 day 02:00:00". That is 2. `extract(epoch from ...)` gives the whole time in seconds. How do you get hours from it?

## Hint 2

You can't build the median of a city from the medians of its days. Remove the step `per_day` and group all parcels by `city` directly.

## Hint 3

Remove the `where`, or Surat has no rows left. For an open parcel the time is NULL, and `percentile_cont` leaves NULL values out by itself. `count(delivered_at)` counts only the parcels that arrived, and `count(*) filter (where delivered_at is null)` counts the open ones.

## Solution

```sql
with times as (
  select city,
         delivered_at,
         extract(epoch from delivered_at - sent_at) / 3600 as hours   -- the whole time
  from parcels
)
select city,
       count(delivered_at)                             as delivered,
       count(*) filter (where delivered_at is null)    as still_open,
       percentile_cont(0.5)  within group (order by hours) as median_hours,
       percentile_cont(0.95) within group (order by hours) as p95_hours
from times
group by city
order by city;
```

## Why it works

The median is the value in the middle of the sorted list, so one parcel with 60 hours can't move it. The p95 shows the slow end. Both need the real single values. An average of daily medians has no clear meaning, because it forgets how many parcels each day had. If you must store daily numbers, store counts per time group (a histogram). Counts can be added up.

`percentile_cont` may calculate a value between two parcels. `percentile_disc` always takes a real one.

Look at `still_open` too. The slowest parcels haven't arrived, so they aren't in any percentile yet. A report without this number looks best when things go worst. SQL Server has `percentile_cont` as a window function, and Azure Monitor has `percentile()`.

## Try next

Add the plain `avg(hours)` next to the median. In which city is the difference bigger, and why?
