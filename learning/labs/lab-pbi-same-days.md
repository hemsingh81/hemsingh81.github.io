---
title: Ten days of June at the lake
kind: sql
topic: Data
level: Medium
minutes: 30
read: pbi-time
summary: A lake with rowing boats counts its visitors. June is only ten days old, and the boat festival has moved from May to June. Add up the season until today, compare fairly, and find the days without a row.
---

## Story

There's a small lake with rowing boats. It opens on 1 April. On Mondays, it's closed. Each evening, somebody writes down how many people came.

Today is Wednesday, 10 June 2026. The owner looks at a page, and he's happy: "Ten days, and we already have more than half of the visitors of May!" Then he looks at last year, and he's sad: "But in June of last year, 1,575 people came. Now it's only 928." He wants to know which of the two is true.

One thing you should know: once a year, there's a boat festival. In 2025, it was on 24 May. In 2026, it was on 6 June.

## Your task

Look first: `select * from visits order by day desc limit 12;`. There's one row for each day on which the lake was open.

1. Create a view `season` with `month` (the first day of the month), `visitors` and `until_now`. The last column adds up the months of the same year. This is the job of `TOTALYTD`.
2. Create a view `same_days` with *one row* and the columns `this_june`, `days_of_may`, `last_june` and `whole_last_june`. The first one counts June 2026 until the last day in the table. The second one takes the same days of May 2026. The third one takes the same days of June 2025. The last one takes all 30 days of June 2025.
3. Create a view `with_festival` with `year` and `visitors`: May and June together, in 2025 and in 2026. In both years, count only until the same day of June.
4. Create a view `no_row` with `day`: all the days from 1 to 10 June 2026 that have no row in the table.

Don't write 10 June into the views of task 2 and 3. Take the last day from the table. Tomorrow, there'll be one more row.

## Setup

```sql
create table visits (day date primary key, visitors int not null);
insert into visits
select d::date,
       20 + 5 * extract(isodow from d)::int
          + case when extract(year from d) = 2026 then 6 else 0 end
          + 10 * (extract(month from d)::int - 4)
          + case when d::date in (date '2025-05-24', date '2026-06-06') then 400 else 0 end
from generate_series(timestamp '2025-04-01', timestamp '2026-06-10', interval '1 day') as d
where extract(isodow from d) <> 1
  and extract(month from d) between 4 and 6;
```

## Starter

```sql
-- Work here. This view compares ten days of June with all of last June.
create view same_days as
select (select sum(visitors) from visits
        where day >= '2026-06-01') as this_june,
       null::bigint as days_of_may,
       (select sum(visitors) from visits
        where day between '2025-06-01' and '2025-06-30') as last_june,
       (select sum(visitors) from visits
        where day between '2025-06-01' and '2025-06-30') as whole_last_june;

select * from same_days;
```

## Check

```js
test("The season grows from month to month", async () => {
  const r = await q("select to_char(month, 'YYYY-MM') as m, visitors::int as v, until_now::int as u from season order by month");
  equal(r.map((x) => `${x.m}: ${x.v}, ${x.u}`), ["2025-04: 1085, 1085", "2025-05: 1825, 2910", "2025-06: 1575, 4485", "2026-04: 1251, 1251", "2026-05: 1602, 2853", "2026-06: 928, 3781"], "Group by month first. Then add up with a window, and start again in each year.");
});

test("Equally many days", async () => {
  const r = await q("select this_june::int as a, days_of_may::int as b, last_june::int as c, whole_last_june::int as d from same_days");
  equal(r.map((x) => `${x.a}, ${x.b}, ${x.c}, ${x.d}`), ["928, 549, 500, 1575"], "Move the last day of the table back by one month, and by one year.");
});

test("The festival is in both numbers", async () => {
  const r = await q("select year::int as y, visitors::int as v from with_festival order by 1");
  equal(r.map((x) => `${x.y}: ${x.v}`), ["2025: 2325", "2026: 2530"], "From 1 May until the same day of June, in both years.");
});

test("The days without a row", async () => {
  const r = await q("select to_char(day, 'YYYY-MM-DD') as d from no_row order by 1");
  equal(r.map((x) => x.d), ["2026-06-01", "2026-06-08"], "Make a list of all the days with generate_series, and keep those without a partner.");
});

test("Tomorrow, the views still work", async () => {
  await q("insert into visits values ('2026-06-11', 100)");
  const r = await q("select this_june::int as a, last_june::int as c from same_days");
  await q("delete from visits where day = '2026-06-11'");
  equal(r.map((x) => `${x.a}, ${x.c}`), ["1028, 555"], "Take the last day with max(day), and don't write it by hand.");
});
```

## Hint 1

`date_trunc('month', day)::date` gives you the first day of the month. After `group by`, you can add up the sums: `sum(sum(visitors)) over (partition by … order by …)`.

## Hint 2

The last day is `(select max(day) from visits)`. A date minus `interval '1 year'` is the same day of last year. Put `::date` behind it.

## Hint 3

For `no_row`, begin with the calendar and not with the visits: `from generate_series(…) as c(day) left join visits v on v.day = c.day::date where v.day is null`.

## Solution

```sql
drop view if exists same_days;

create view season as
select date_trunc('month', day)::date as month,
       sum(visitors) as visitors,
       sum(sum(visitors)) over (partition by extract(year from date_trunc('month', day))
                                order by date_trunc('month', day)) as until_now
from visits
group by date_trunc('month', day);

create view same_days as
with t as (select max(day) as today from visits)
select sum(visitors) filter (where day between '2026-06-01' and today) as this_june,
       sum(visitors) filter (where day between '2026-05-01'
                             and (today - interval '1 month')::date) as days_of_may,
       sum(visitors) filter (where day between '2025-06-01'
                             and (today - interval '1 year')::date) as last_june,
       sum(visitors) filter (where day between '2025-06-01' and '2025-06-30') as whole_last_june
from visits cross join t;

create view with_festival as
with t as (select max(day) as today from visits)
select extract(year from day)::int as year, sum(visitors) as visitors
from visits cross join t
where day between '2025-05-01' and (today - interval '1 year')::date
   or day between '2026-05-01' and today
group by 1;

create view no_row as
select c.day::date as day
from generate_series(timestamp '2026-06-01', timestamp '2026-06-10', interval '1 day') as c(day)
left join visits v on v.day = c.day::date
where v.day is null;

select * from same_days;
```

## Why it works

- **The first page compared ten days with thirty.** 928 and 1,575 look like a bad June. With equally many days, it's 928 and 500.
- **But 928 is too good to be true, too.** 400 more people came because of the boat festival. Last year, that day was in May. So ten days of June now have a festival in them, and last year they didn't.
- **Together, the two months are honest.** From 1 May until 10 June, 2,325 people came in 2025, and 2,530 in 2026. That's 8.8 percent more. It's a good season, but not a miracle.
- **A sum over a window starts again in each year.** That's what `partition by` does. In Power BI, `TOTALYTD` does this for you.
- **The empty days are Mondays.** The lake is closed then. That's why the functions in Power BI need a calendar, and not the days from the table with the visits.
- **`max(day)` is the "today" of your data.** Tomorrow, the same views count eleven days on both sides, and nobody has to change them.

## Try next

Work out the last thirty days, once for 10 June 2026 and once for 10 June 2025. Is the festival in both of them? Then make a view that shows the visitors of each month, and beside them the visitors of the same month last year. What does the row for June say, and what would you write into the title?
