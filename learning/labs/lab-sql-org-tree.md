---
title: Everybody below Anita, and Anita below herself
kind: sql
topic: Data
level: Medium
minutes: 25
read: db-interview-tier2, db-execution-plans
summary: Walk down a tree of managers with a recursive query, and stay safe when the data has a circle.
---

## Story

Rekha from compliance must send a new rule to everybody who works below Anita. Neha wrote a query with two parts: people directly below Anita, and people one step deeper. This was correct when the team was small. Now Karan and Rohan work further down, and they never got the email. The auditor noticed it before Rekha did. A recursive query can go down to any depth. But last night somebody made a typing mistake in the staff system. It now says that Anita's manager is Amit, who himself works below Anita. A simple recursive query would walk in this circle forever.

## Your task

1. Return everybody below Anita (id 2), at any depth, with the columns `id`, `name`, `level`. People directly below her have level 1.
2. Use `with recursive`. The query must also work when the tree grows deeper.
3. The circle in the data must not stop you. Each person appears once, and Anita herself doesn't appear. (The lab stops a query without an end and shows an error about `temp_file_limit`.)
4. Don't change the table. Somebody else will repair the typing mistake.

## Setup

```sql
-- A small limit, so that a query without an end stops early with an error.
set temp_file_limit = '20MB';

create table employees (
  id         int primary key,
  name       text not null,
  manager_id int
);

insert into employees values
  (1,  'Rajesh',  null),
  (2,  'Anita',   7),      -- the typing mistake: this should be 1
  (3,  'Sandeep', 1),
  (4,  'Rahul',   3),
  (5,  'Kavita',  2),
  (6,  'Mohan',   2),
  (7,  'Amit',    5),
  (8,  'Manoj',   5),
  (9,  'Karan',   7),
  (10, 'Rohan',   9),
  (11, 'Simran',  6);
```

## Starter

```sql
-- Level 1: people directly below Anita
select e.id, e.name, 1 as level
from employees e
where e.manager_id = 2

union all

-- Level 2: people below level 1. And who is below level 2?
select e.id, e.name, 2 as level
from employees e
join employees m on m.id = e.manager_id
where m.manager_id = 2

order by level, id;
```

## Check

```js
const names = rows.map((r) => r.name);
const levelOf = (name) => rows.filter((r) => r.name === name).map((r) => Number(r.level));

test("People at every depth are in the list", async () => {
  const missing = ["Kavita", "Mohan", "Amit", "Manoj", "Simran", "Karan", "Rohan"].filter((n) => !names.includes(n));
  equal(missing, [], "These people work below Anita, but they are missing.");
});

test("Nobody appears twice, and Anita isn't below herself", async () => {
  ok(rows.length > 0, "Your last statement gave no rows.");
  equal(names.filter((n, i) => names.indexOf(n) !== i), [], "These names appear more than once.");
  ok(!names.includes("Anita"), "Anita is in the list of people below Anita.");
});

test("People outside of Anita's team are not in the list", async () => {
  equal(names.filter((n) => ["Rajesh", "Sandeep", "Rahul"].includes(n)), [], "These people don't work below Anita.");
});

test("The level is the number of steps from Anita", async () => {
  equal(["Kavita", "Amit", "Simran", "Karan", "Rohan"].map(levelOf), [[1], [2], [2], [3], [4]], "Levels of Kavita, Amit, Simran, Karan and Rohan.");
});

test("The table is unchanged", async () => {
  const r = await q("select count(*) as n, max(manager_id) filter (where id = 2) as boss from employees");
  equal([Number(r[0].n), r[0].boss], [11, 7], "Number of people, and the manager of Anita.");
});

test("A new person one level deeper is found too", async () => {
  await q("insert into employees values (12, 'Neha', 10)");
  let again;
  try { again = await q(sql); } catch (e) { ok(/\brecursive\b/i.test(sql), "Use with recursive, so that the depth doesn't matter."); return; }
  ok(again.some((r) => r.name === "Neha"), "Neha started below Rohan, but your query doesn't find her.");
});
```

## Hint 1

A recursive query has two parts with `union all` between them. The first part finds the start: the people directly below Anita. The second part joins `employees` with the rows found so far, and runs again until it finds nothing new.

## Hint 2

In a circle there is always something new, so the query never ends. A plain `union` removes equal rows, but the `level` is different in each round, so no two rows are equal. Each row must remember which people are already on its way.

## Hint 3

Carry an array: start with `array[2, id] as path`, and add each person with `b.path || e.id`. In the second part, continue only `where e.id <> all (b.path)`. Because 2 is in the path from the beginning, Anita can't come back.

## Solution

```sql
with recursive below as (
  -- the start: people directly below Anita
  select id, name, 1 as level, array[2, id] as path
  from employees
  where manager_id = 2

  union all

  -- one step down, again and again
  select e.id, e.name, b.level + 1, b.path || e.id
  from employees e
  join below b on b.id = e.manager_id
  where e.id <> all (b.path)        -- never visit a person twice on one way
)
select id, name, level
from below
order by level, id;
```

## Why it works

Each round takes only the rows of the round before and looks one step deeper. When a round finds nobody, the query ends. The path is the memory: it says who is already on this way, so a circle is cut at the point where it would close.

"Our data has no circles" is a hope, not a rule. A foreign key only checks that the manager exists. PostgreSQL 14 and newer can do the same with less code: `cycle id set is_cycle using path`. SQL Server has recursive queries too. It stops with an error after 100 rounds, unless you set `maxrecursion`.

The same pattern works for folders, product categories and parts of a machine. For big trees, put an index on `manager_id`, because each round searches this column.

## Try next

Start from Sandeep (id 3), then from Rajesh (id 1). Rajesh is the head of the company, but Anita's whole team is missing below him. Why?
