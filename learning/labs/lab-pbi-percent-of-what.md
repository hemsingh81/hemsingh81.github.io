---
title: The most wanted song
kind: sql
topic: Data
level: Medium
minutes: 25
read: pbi-calculate
summary: Three villages send their song wishes to a small radio station, and each one has a different percent. Work out shares of everything, of a group and of the villages that somebody has clicked, and see why a percent needs the word "of".
---

## Story

A small radio station plays music for three villages: Hilltop, Millford and Seaview. On Friday and on Saturday, people could send in their wishes: a love song, a dance song or an old song.

On Sunday, the phone doesn't stop. "We sent 78 percent of the dance songs!" says Millford. "No, 70 percent," says somebody else from Millford. "It says 35 percent here," says the woman at the radio. All three are looking at the same 70 wishes. She needs a page that says *of what*.

## Your task

Look first: `select * from wishes;`. Each row is one village, one day and one kind of song. Write all the percents with one digit after the point, and give each one the name from the list.

1. Create a view `share_all` with `village`, `wishes` and `of_all`: how many percent of *all* wishes came from this village? This is the job of `REMOVEFILTERS` on the villages.
2. Create a view `one_cell` with `kind`, `village`, `wishes`, `of_kind`, `of_village` and `of_all`. It has one row for each kind and village that has wishes. The upper number is always the same. Only the lower one changes.
3. The table `clicked` holds the villages that somebody has chosen in a slicer. Create a view `share_clicked` with `village`, `wishes`, `of_all` and `of_clicked`, only for these villages. `of_all` still counts all three villages below the line, like `REMOVEFILTERS`. `of_clicked` counts only the chosen ones, like `ALLSELECTED`.
4. Create a view `beside_hilltop` with `village`, `wishes`, `hilltop` and `more`. The column `hilltop` shows the wishes of Hilltop in *every* row, like a condition in `CALCULATE` that replaces the filter of the row. `more` is the difference: the wishes of the village minus the wishes of Hilltop.
5. Create a view `saturday_share` with `village`, `wishes` and `of_saturday`: the share of each village, but only for Saturday, above *and* below the line.

## Setup

```sql
create table wishes (village text, day text, kind text, wishes int not null);
insert into wishes values
  ('Hilltop', 'Friday', 'Love', 10), ('Hilltop', 'Saturday', 'Love', 20),
  ('Hilltop', 'Friday', 'Dance', 5), ('Hilltop', 'Saturday', 'Dance', 15),
  ('Hilltop', 'Friday', 'Old', 10),
  ('Millford', 'Friday', 'Love', 14), ('Millford', 'Saturday', 'Love', 6),
  ('Millford', 'Friday', 'Dance', 20), ('Millford', 'Saturday', 'Dance', 50),
  ('Millford', 'Friday', 'Old', 5), ('Millford', 'Saturday', 'Old', 5),
  ('Seaview', 'Friday', 'Love', 10), ('Seaview', 'Saturday', 'Love', 10),
  ('Seaview', 'Friday', 'Old', 2), ('Seaview', 'Saturday', 'Old', 18);

create table clicked (village text);
insert into clicked values ('Hilltop'), ('Seaview');
```

## Starter

```sql
-- Work here. This view says 100 percent for each village.
-- The lower number sees only its own village.
create view share_all as
select village, sum(wishes) as wishes,
       round(100.0 * sum(wishes) / sum(wishes), 1) as of_all
from wishes
group by village;

select * from share_all order by village;
```

## Check

```js
test("The share of everything", async () => {
  const r = await q("select village as v, wishes::int as w, of_all::float8 as p from share_all order by 1");
  equal(r.map((x) => `${x.v}: ${x.w} = ${x.p}`), ["Hilltop: 60 = 30", "Millford: 100 = 50", "Seaview: 40 = 20"], "Below the line, you need all 200 wishes. A window with empty brackets sees all the groups.");
});

test("One cell, three percents", async () => {
  const r = await q("select kind as k, village as v, wishes::int as w, of_kind::float8 as a, of_village::float8 as b, of_all::float8 as c from one_cell order by 1, 2");
  equal(r.map((x) => `${x.k}, ${x.v}: ${x.w} = ${x.a} / ${x.b} / ${x.c}`), ["Dance, Hilltop: 20 = 22.2 / 33.3 / 10", "Dance, Millford: 70 = 77.8 / 70 / 35", "Love, Hilltop: 30 = 42.9 / 50 / 15", "Love, Millford: 20 = 28.6 / 20 / 10", "Love, Seaview: 20 = 28.6 / 50 / 10", "Old, Hilltop: 10 = 25 / 16.7 / 5", "Old, Millford: 10 = 25 / 10 / 5", "Old, Seaview: 20 = 50 / 50 / 10"], "Group by kind and village. Use partition by for the first two percents.");
});

test("What somebody has clicked", async () => {
  const r = await q("select village as v, wishes::int as w, of_all::float8 as a, of_clicked::float8 as c from share_clicked order by 1");
  equal(r.map((x) => `${x.v}: ${x.w} = ${x.a} / ${x.c}`), ["Hilltop: 60 = 30 / 60", "Seaview: 40 = 20 / 40"], "A window only sees the rows after where. For of_all, you need a small query of its own.");
});

test("The view follows the click", async () => {
  await q("insert into clicked values ('Millford')");
  const r = await q("select village as v, of_clicked::float8 as c from share_clicked order by 1");
  await q("delete from clicked where village = 'Millford'");
  equal(r.map((x) => `${x.v}: ${x.c}`), ["Hilltop: 30", "Millford: 50", "Seaview: 20"], "Don't write the names of the villages into the view. Read them from the table clicked.");
});

test("Hilltop beside each village", async () => {
  const r = await q("select village as v, wishes::int as w, hilltop::int as h, more::int as m from beside_hilltop order by 1");
  equal(r.map((x) => `${x.v}: ${x.w} - ${x.h} = ${x.m}`), ["Hilltop: 60 - 60 = 0", "Millford: 100 - 60 = 40", "Seaview: 40 - 60 = -20"], "The 60 of Hilltop must stand in every row.");
});

test("Only Saturday", async () => {
  const r = await q("select village as v, wishes::int as w, of_saturday::float8 as p from saturday_share order by 1");
  equal(r.map((x) => `${x.v}: ${x.w} = ${x.p}`), ["Hilltop: 35 = 28.2", "Millford: 61 = 49.2", "Seaview: 28 = 22.6"], "124 wishes came on Saturday. This number stands below the line.");
});
```

## Hint 1

`sum(sum(wishes)) over ()` adds up the sums of all the groups. It stands below the line. The first `sum` belongs to `group by`, and the second one belongs to the window.

## Hint 2

For `one_cell`, group by `kind, village`. Then `over (partition by kind)` gives the sum of the kind, `over (partition by village)` gives the sum of the village, and `over ()` gives everything.

## Hint 3

In `share_clicked`, write `where village in (select village from clicked)`. Then `over ()` sees only the chosen villages. That's good for `of_clicked`. For `of_all`, use `(select sum(wishes) from wishes)`. If you've changed a view, drop the old one first: `drop view if exists share_all;`.

## Solution

```sql
drop view if exists share_all;

create view share_all as
select village, sum(wishes) as wishes,
       round(100.0 * sum(wishes) / sum(sum(wishes)) over (), 1) as of_all
from wishes
group by village;

create view one_cell as
select kind, village, sum(wishes) as wishes,
       round(100.0 * sum(wishes) / sum(sum(wishes)) over (partition by kind), 1) as of_kind,
       round(100.0 * sum(wishes) / sum(sum(wishes)) over (partition by village), 1) as of_village,
       round(100.0 * sum(wishes) / sum(sum(wishes)) over (), 1) as of_all
from wishes
group by kind, village;

create view share_clicked as
select village, sum(wishes) as wishes,
       round(100.0 * sum(wishes) / (select sum(wishes) from wishes), 1) as of_all,
       round(100.0 * sum(wishes) / sum(sum(wishes)) over (), 1) as of_clicked
from wishes
where village in (select village from clicked)
group by village;

create view beside_hilltop as
select village, sum(wishes) as wishes,
       (select sum(wishes) from wishes where village = 'Hilltop') as hilltop,
       sum(wishes) - (select sum(wishes) from wishes where village = 'Hilltop') as more
from wishes
group by village;

create view saturday_share as
select village, sum(wishes) as wishes,
       round(100.0 * sum(wishes) / sum(sum(wishes)) over (), 1) as of_saturday
from wishes
where day = 'Saturday'
group by village;

select * from one_cell order by kind, village;
```

## Why it works

Millford sent 70 wishes for dance songs. That's 77.8 percent of the dance songs, 70 percent of Millford's wishes, and 35 percent of everything. Nobody on the phone was wrong. They only forgot the word *of*.

In DAX, you choose the lower number by the filter that you take away. In SQL, you choose it by the window. `partition by kind` means: look at everybody with the same kind. Empty brackets mean: look at every row that is left after `where`.

And that's the trap in task 3. A window comes after `where`. If the query keeps only the chosen villages, `over ()` can't see the third one any more. So the window does the job of `ALLSELECTED`, and for `REMOVEFILTERS` you need a small query of its own.

## Try next

The radio can only play ten songs. How many does each village get, if you share them by `of_all`? And how many by `of_clicked`? Then insert a new village with only one wish. What does a fair rule look like now? That's no longer a question for SQL.
