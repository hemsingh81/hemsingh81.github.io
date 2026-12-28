---
title: Race numbers and shirts
kind: sql
topic: Data
level: Easy
minutes: 25
read: pbi-power-query
summary: Helpers at three desks have typed the sign-ups for a village run, each in their own way. By noon, the printer must know how many shirts of each size are needed. Clean the list, find the one open question, and check the first and the last date.
---

## Story

On Sunday, a village has its yearly run. Everybody who signed up gets a shirt. Helpers at three desks have typed the sign-ups into one table, and the printer wants the numbers by noon. "Seventeen rows, so seventeen shirts!" says a helper. But the last run had a box of shirts left, all in the wrong size.

You'll do the same steps as in Power Query, only written in SQL. Nothing in the table `typed` may be changed. Your views are the recipe.

## Your task

Look first: `select * from typed;`. The dates are text, with the **day first**. In the list `sizes`, you find the spellings that are known.

1. Create a view `runners` with `start_no` (a whole number), `size` and `signed_on` (a date). Leave out the empty row and the total. Clean the spelling (spaces, capital letters), and take the size from the list `sizes`. If a spelling isn't in the list, the size is `(Blank)`. The same runner with the same size and date stands there only once.
2. Create a view `open_questions` with the `start_no` of each runner who still has more than one size.
3. Create a view `shirts` with `size` and `shirts`: how many of each size can be ordered today? Runners with an open question don't count yet.
4. Create a view `date_check` with one row: `first_day` and `last_day` of the sign-ups.

## Setup

```sql
create table typed (n int primary key, start_no text, shirt text, signed_on text);
insert into typed values
  (1, '101', 'M', '03/09/2026'),        (2, '102', 'medium ', '04/09/2026'),
  (3, '103', 'L', '04/09/2026'),        (4, '104', ' small', '07/09/2026'),
  (5, '105', 'Large', '08/09/2026'),    (6, '106', 'XS', '09/09/2026'),
  (7, null, null, null),                (8, 'Total', '6', null),
  (9, '106', 'xs', '09/09/2026'),       (10, '107', 'MEDIUM', '11/09/2026'),
  (11, '108', 'l ', '12/09/2026'),      (12, '109', 'S', '14/09/2026'),
  (13, '110', 'Small', '15/09/2026'),   (14, '111', 'M', '18/09/2026'),
  (15, '105', 'L', '08/09/2026'),       (16, '112', 'L', '21/09/2026'),
  (17, '110', 'm', '15/09/2026');

create table sizes (spelling text primary key, size text not null);
insert into sizes values
  ('S', 'S'), ('Small', 'S'), ('M', 'M'), ('Medium', 'M'), ('L', 'L'), ('Large', 'L');
```

## Starter

```sql
-- Work here. This view doesn't clean anything yet.
create view runners as
select start_no, shirt as size, signed_on
from typed;

select * from runners;
```

## Check

```js
test("Thirteen clean rows, each with a number and a date", async () => {
  const r = await q("select start_no::int as s, size, to_char(signed_on, 'YYYY-MM-DD') as d from runners order by 1, 2");
  equal(r.length, 13, "The empty row and the total don't belong here. Clean first, and then remove duplicates.");
  equal(r.filter((x) => x.s === 105).map((x) => x.size + " " + x.d), ["L 2026-09-08"], "Large and L are the same size. After the cleaning, runner 105 is there once.");
  equal(r.filter((x) => x.s === 104).map((x) => x.size), ["S"], "There's a space in front of small. TRIM removes it.");
});

test("The unknown size stays visible", async () => {
  const r = await q("select start_no::int as s from runners where size = '(Blank)'");
  equal(r.map((x) => x.s), [106], "XS isn't in the list. A LEFT JOIN keeps the runner, and COALESCE gives the gap a name.");
});

test("One question is still open", async () => {
  const r = await q("select start_no::int as s from open_questions");
  equal(r.map((x) => x.s), [110], "Who stands in runners with more than one size?");
});

test("The order for the printer", async () => {
  const r = await q("select size, shirts::int as n from shirts order by size");
  equal(r.map((x) => `${x.size}: ${x.n}`), ["(Blank): 1", "L: 4", "M: 4", "S: 2"], "Leave out everybody who is in open_questions.");
});

test("The first and the last day make sense", async () => {
  const r = await q("select to_char(first_day, 'YYYY-MM-DD') as a, to_char(last_day, 'YYYY-MM-DD') as b from date_check");
  equal(r.map((x) => [x.a, x.b]), [["2026-09-03", "2026-09-21"]], "All sign-ups are from September. If yours start in March, the day and the month have changed places.");
});

test("The original is still there", async () => {
  const r = await q("select count(*)::int as n from typed");
  equal(r[0].n, 17, "Don't delete anything in typed. The recipe only reads it.");
});
```

## Hint 1

Go in small steps, and write each step as its own part with `with`. First the filter: `where start_no is not null and start_no <> 'Total'`. For the spelling, `trim()` removes the spaces, and `initcap()` writes the first letter large and the others small.

## Hint 2

`to_date(signed_on, 'DD/MM/YYYY')` says which part is the day. For the size, use a `left join` to `sizes`, with the cleaned spelling on one side. `select distinct` must come at the end, when both rows of runner 105 really look the same.

## Hint 3

For `open_questions`, group `runners` by `start_no`, and keep the groups with `having count(*) > 1`. In `shirts`, leave them out with `where start_no not in (select start_no from open_questions)`.

## Solution

```sql
drop view if exists runners;

create view runners as
with only_runners as (
  select start_no::int as start_no, initcap(trim(shirt)) as spelling,
         to_date(signed_on, 'DD/MM/YYYY') as signed_on
  from typed
  where start_no is not null and start_no <> 'Total'
)
select distinct r.start_no, coalesce(s.size, '(Blank)') as size, r.signed_on
from only_runners r
left join sizes s on s.spelling = r.spelling;

create view open_questions as
select start_no from runners group by start_no having count(*) > 1;

create view shirts as
select size, count(*) as shirts
from runners
where start_no not in (select start_no from open_questions)
group by size;

create view date_check as
select min(signed_on) as first_day, max(signed_on) as last_day from runners;

select * from shirts order by size;
```

## Why it works

Seventeen rows were typed, but only twelve people run. Two rows weren't runners. Runner 105 and runner 106 were typed twice, and after the cleaning, these double rows look the same. So `distinct` can remove them.

Runner 110 is different. One desk wrote *Small*, and another one wrote *m*. No program can know which is right. You leave this shirt out today, and somebody phones the runner.

And the size *XS* isn't in the list. With an inner join, this runner would have disappeared, and would stand there on Sunday without a shirt. The gap is useful, because it shows you what to ask the printer.

## Try next

The printer also has *XS*. Add the row `('Xs', 'XS')` to the table `sizes`, and look at `shirts` again. Why must the spelling be `Xs`? And which view did you have to change?
