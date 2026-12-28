---
title: A small table, the same answers
kind: sql
topic: Data
level: Medium
minutes: 35
read: pbi-slow
summary: The gate of a swimming pool writes a row for each visit, and the board at the entrance has become slow. Build two small tables that still give the right answers, also for the average and for the number of different swimmers.
---

## Story

A swimming pool has two gates, Front and Garden. When somebody leaves, the gate writes a row: when they came, which card they used, and how many minutes they stayed.

A big board at the entrance shows the week. It reads all the rows again each minute, and it has become slow. So a helper made a small table with one row per day.

Now the board is fast. But it says that 379 different people swam this week. The pool has only given out 60 cards.

## Your task

Look first: `select * from gate_log order by came limit 10;`

1. Create a table `pool_hours` with one row for each day, hour and gate: `day`, `hour`, `gate`, `visits` and `minutes`. The last one is the sum of all minutes. The day and the hour are the ones when somebody came.
2. Create a view `gate_week` with one row for each gate: `gate`, `visits` and `avg_minutes`. It's the average length of one visit, with one decimal place. It reads only `pool_hours`.
3. The board also needs the number of different swimmers in the whole week. `pool_hours` can't know it. So create a second small table, `pool_cards`, with one row for each day and card. Then create a view `swimmers` with one row and one column, `swimmers`.

No view may read `gate_log`.

## Setup

```sql
create table gate_log (came timestamp not null, gate text not null, card_no int not null, minutes int not null);
insert into gate_log
select timestamp '2026-07-06' + make_interval(days => d, hours => h, mins => (s * 5 + d) % 60),
       case when (s + h + d) % 4 = 0 then 'Garden' else 'Front' end,
       1 + (d * 17 + h * 13 + s * 5) % 56,
       case when h < 10 then 90 when h between 13 and 16 then 30 else 50 end
         + (s + d) % 5 + case when (s + h + d) % 4 = 0 then 10 else 0 end
from generate_series(0, 6) d
cross join generate_series(8, 19) h
cross join generate_series(0, case when h < 10 then 1 when h between 13 and 16 then 11 else 4 end) s;
-- On Sunday, somebody with a new card comes twice.
insert into gate_log values
  ('2026-07-12 09:05', 'Front', 60, 30),
  ('2026-07-12 17:40', 'Garden', 60, 95);
```

## Starter

```sql
-- Work here. The helper's version is fast, but two numbers are wrong.
drop table if exists pool_hours cascade;
create table pool_hours as
select came::date as day, extract(hour from came)::int as hour, gate,
       count(*)::int as visits,
       avg(minutes) as minutes
from gate_log
group by 1, 2, 3;

create or replace view gate_week as
select gate, sum(visits)::int as visits, round(avg(minutes), 1) as avg_minutes
from pool_hours
group by gate;

drop table if exists pool_cards cascade;
create table pool_cards as
select came::date as day, count(distinct card_no)::int as cards
from gate_log
group by 1;

create or replace view swimmers as
select sum(cards)::int as swimmers from pool_cards;

select * from gate_week order by gate;
select * from swimmers;
```

## Check

```js
const rows = async (sql) => await q(sql);

test("pool_hours has one row for each day, hour and gate", async () => {
  const r = await rows("select count(*)::int as n, count(distinct (day, hour, gate))::int as d, sum(visits)::int as v from pool_hours");
  equal([r[0].n, r[0].d, r[0].v], [160, 160, 576], "Group by the day, the hour and the gate. Count the visits.");
});

test("pool_hours keeps the sum of the minutes, and not an average", async () => {
  const r = await rows("select round(sum(minutes))::int as m from pool_hours");
  equal(r[0].m, 25779, "An average can't be added up later. Save sum(minutes).");
});

test("The average length of a visit is right for each gate", async () => {
  const r = await rows("select gate, visits::int as v, avg_minutes::float as a from gate_week order by gate");
  equal(r.map((x) => `${x.gate}: ${x.v}, ${x.a}`), ["Front: 432, 42.3", "Garden: 144, 52.1"], "Divide at the very end: all the minutes by all the visits.");
});

test("Different swimmers in the whole week", async () => {
  const r = await rows("select swimmers::int as s from swimmers");
  equal(r.map((x) => x.s), [57], "Somebody who comes on five days is one swimmer, and not five.");
});

test("pool_cards has one row for each day and card", async () => {
  const r = await rows("select count(*)::int as n, count(distinct (day, card_no))::int as d from pool_cards");
  equal([r[0].n, r[0].d], [379, 379], "Card 60 came twice on Sunday. That's one row.");
});

test("No view reads the large log", async () => {
  const r = await rows("select view_name::text as v from information_schema.view_table_usage where table_name = 'gate_log' order by 1");
  equal(r.map((x) => x.v), [], "Read pool_hours and pool_cards in your views.");
});
```

## Hint 1

A sum may be added up later, and a number of rows, too. An average may not. So `pool_hours` needs `sum(minutes)`.

## Hint 2

In the view, divide only once, at the end: `round(sum(minutes)::numeric / sum(visits), 1)`. In PostgreSQL, a whole number divided by a whole number loses everything after the point. That's why there's a `::numeric`.

## Hint 3

For `pool_cards`, you need the cards themselves, and not how many there are: `select distinct came::date as day, card_no from gate_log`. Then the view can use `count(distinct card_no)`.

## Solution

```sql
drop table if exists pool_hours cascade;
create table pool_hours as
select came::date as day, extract(hour from came)::int as hour, gate,
       count(*)::int as visits,
       sum(minutes)::int as minutes
from gate_log
group by 1, 2, 3;

create view gate_week as
select gate, sum(visits)::int as visits,
       round(sum(minutes)::numeric / sum(visits), 1) as avg_minutes
from pool_hours
group by gate;

drop table if exists pool_cards cascade;
create table pool_cards as
select distinct came::date as day, card_no
from gate_log;

create view swimmers as
select count(distinct card_no)::int as swimmers
from pool_cards;

select * from gate_week order by gate;
select * from swimmers;
```

## Why it works

- **Sums can be added up again.** 576 visits became 160 rows. All the minutes and all the visits are still in there. So you can make a day out of the hours, and a week out of the days.
- **The average comes last.** In the early morning, two people swim for ninety minutes. In the afternoon, twelve people stay for half an hour. The helper gave both hours the same weight. So the gate Front had 51.6 minutes, and not 42.3.
- **Different people can't be added up.** On each day, there were about 54 different cards. Added up, that's 379. But most of them came on several days. In truth, 57 cards were used.
- **`pool_cards` keeps what the question needs.** It has forgotten the hour, the gate and the minutes. It still knows who came. That's its grain: one card on one day.
- **It's the same in Power BI.** If the small table only has the number of different customers for each day, no measure can work out the right number for a month.

## Try next

The boss asks: "How many different people used the gate Garden this week?" Can `pool_cards` answer that? Which field is missing? Add it, and look at how many rows the table has now. Then check that `swimmers` still says 57.
