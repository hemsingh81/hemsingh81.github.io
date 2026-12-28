---
title: Three equal branches at the toy library
kind: sql
topic: Data
level: Easy
minutes: 25
read: pbi-first-report
summary: Asha lends toys to children in three branches, and her new chart says that all three are equally busy. Find the missing line, put the months in order, ask the question for one month, and find two loans that belong to no branch.
---

## Story

Asha runs a toy library. Children borrow a train or a puzzle and bring it back after two weeks. There are three branches, and one of them must close on Saturdays, because there aren't enough helpers. "The chart says that all three are equally busy," she says. "So I'll take the smallest one, Harbour." The woman who works there looks at her: "On Saturdays? We have a queue up to the street!"

A visual in Power BI is a question to the tables. Here, you write the same questions in SQL. So you see what each chart really asks, and you don't need Power BI for it.

## Your task

Look first: `select * from by_branch;`. That's Asha's chart. Then look at `loans`, `branches` and `calendar`.

1. Repair the view `by_branch` (columns `branch` and `loans`): each branch shows its own loans. The column names in the two tables are different, so nobody has drawn the line.
2. Two loans have a branch number that doesn't exist. Power BI puts them into a row called *(Blank)*. Do the same in `by_branch`: one row with the name `(Blank)`. Nothing may get lost.
3. Create a view `by_month` with `month_name` and `loans`. September comes first, then October, then November.
4. Create a view `october` with `branch` and `loans`: the same as `by_branch`, but as if somebody had chosen October in a slicer.
5. Create a view `total_check` with one row and two columns: `card` (all loans) and `bars` (the sum of all rows in `by_branch`). They must be equal.

## Setup

```sql
create table branches (no int primary key, branch text not null);
insert into branches values (1, 'Park'), (2, 'Market'), (3, 'Harbour');

create table calendar (day date primary key, month int not null, month_name text not null);
insert into calendar
select d::date, extract(month from d), to_char(d, 'FMMonth')
from generate_series(timestamp '2026-09-01', timestamp '2026-11-30', interval '1 day') as d;

create table loans (id int primary key, day date not null, branch_no int not null, toy text not null);
insert into loans values
  (1, '2026-09-02', 1, 'Train'),   (2, '2026-09-05', 3, 'Puzzle'),  (3, '2026-09-08', 1, 'Kite'),
  (4, '2026-09-12', 3, 'Train'),   (5, '2026-09-15', 2, 'Puzzle'),  (6, '2026-09-22', 1, 'Drum'),
  (7, '2026-09-26', 3, 'Kite'),    (8, '2026-10-01', 2, 'Train'),   (9, '2026-10-03', 3, 'Drum'),
  (10, '2026-10-06', 1, 'Puzzle'), (11, '2026-10-10', 3, 'Puzzle'), (12, '2026-10-10', 3, 'Train'),
  (13, '2026-10-13', 9, 'Kite'),   (14, '2026-10-17', 3, 'Kite'),   (15, '2026-10-20', 1, 'Train'),
  (16, '2026-10-24', 3, 'Drum'),   (17, '2026-10-29', 2, 'Puzzle'), (18, '2026-11-03', 1, 'Kite'),
  (19, '2026-11-07', 3, 'Train'),  (20, '2026-11-07', 3, 'Puzzle'), (21, '2026-11-11', 9, 'Drum'),
  (22, '2026-11-14', 3, 'Kite'),   (23, '2026-11-18', 2, 'Drum'),   (24, '2026-11-21', 3, 'Train'),
  (25, '2026-11-28', 3, 'Puzzle');

-- Asha's chart: something is missing here
create view by_branch as
select b.branch, (select count(*) from loans) as loans
from branches b
group by b.branch;
```

## Starter

```sql
-- Work here
drop view by_branch;

create view by_branch as
select b.branch, (select count(*) from loans) as loans
from branches b
group by b.branch;
```

## Check

```js
test("Each branch shows its own loans", async () => {
  const r = await q("select branch, loans::int as n from by_branch where branch <> '(Blank)' order by branch");
  equal(r.map((x) => `${x.branch}: ${x.n}`), ["Harbour: 13", "Market: 4", "Park: 6"], "25 in every row? Then no line leads from the branch to the loans. Compare the column names of the two tables.");
});

test("The two loans without a branch are there, too", async () => {
  const r = await q("select loans::int as n from by_branch where branch = '(Blank)'");
  equal(r.map((x) => x.n), [2], "Begin with the loans, and keep all of them. COALESCE gives a name to an empty branch.");
});

test("The months stand in the right order", async () => {
  const r = await q("select * from by_month");
  equal(r.map((x) => `${x.month_name}: ${Number(x.loans)}`), ["September: 7", "October: 10", "November: 8"], "Sorted by the name, November comes first. Sort by the number of the month.");
});

test("October shows only October", async () => {
  const r = await q("select branch, loans::int as n from october order by branch");
  equal(r.map((x) => `${x.branch}: ${x.n}`), ["(Blank): 1", "Harbour: 5", "Market: 2", "Park: 2"], "The filter is on the calendar. It travels to the loans over the day.");
});

test("The parts give the total", async () => {
  const r = await q("select card::int as card, bars::int as bars from total_check");
  equal(r.map((x) => [x.card, x.bars]), [[25, 25]], "One row: the count of all loans, and the sum of all rows in by_branch.");
});
```

## Hint 1

A line between two tables is a join. Compare the column names in `loans` and in `branches`. Which two belong together? Join on them, and count the loans for each branch.

## Hint 2

The condition is `b.no = l.branch_no`. If you begin with `loans` and use a `left join` to `branches`, no loan gets lost. A loan with the number 9 finds no branch, so `b.branch` is empty. `coalesce(b.branch, '(Blank)')` gives it a name. Group by the same expression.

## Hint 3

For the months, group by `c.month, c.month_name` and sort by `c.month`. You don't have to show the number. For `october`, copy your repaired view, join the calendar, and add `where c.month = 10`.

## Solution

```sql
drop view by_branch;

-- the line: branch_no belongs to no
create view by_branch as
select coalesce(b.branch, '(Blank)') as branch, count(*) as loans
from loans l
left join branches b on b.no = l.branch_no
group by coalesce(b.branch, '(Blank)');

-- shown by name, sorted by number
create view by_month as
select c.month_name, count(*) as loans
from loans l
join calendar c on c.day = l.day
group by c.month, c.month_name
order by c.month;

-- the slicer is one more condition
create view october as
select coalesce(b.branch, '(Blank)') as branch, count(*) as loans
from loans l
left join branches b on b.no = l.branch_no
join calendar c on c.day = l.day
where c.month = 10
group by coalesce(b.branch, '(Blank)');

create view total_check as
select (select count(*) from loans)       as card,
       (select sum(loans) from by_branch) as bars;

select * from by_branch order by loans desc;
```

## Why it works

Asha's chart asked for the name of each branch, and for the number of *all* loans. Nothing connected the two. So each branch got 25. After the repair, Harbour has 13 of the 25 loans. It's the smallest branch, but the busiest one.

The two loans with the number 9 are a typing mistake. An inner join would drop them, and nobody would notice. Power BI keeps such rows and shows them as *(Blank)*. That row is useful: it tells you that a key is wrong in the source.

And the last view is the check that would have warned Asha: do the parts give the total?

## Try next

Asha really wants to know about Saturdays. Write a new query like the one in `by_branch`, but count only Saturdays: `extract(isodow from day) = 6`. How many of Harbour's loans were made on a Saturday?
