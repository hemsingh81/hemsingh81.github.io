---
title: The school trip list
kind: sql
topic: Data
level: Medium
minutes: 30
read: ds-columns, ds-own-keys
summary: One list for a school trip, and four readers who each need something else. Open only the columns that they need, build a window for the photo wall, and let the parents change exactly two things.
---

## Story

Tomorrow, forty children go to the old fort by bus. (There are only five in this lab, so you don't have to count.) Lata has printed the list for the bus driver, and he has stuck it to the window of the bus, with the good intention that everybody finds their bus. Now the whole car park can read where the children live, and who mustn't eat nuts. The paper is gone again after two minutes. But in the database, the driver can still read everything, although Lata took one column away from him this morning.

## Your task

All of it is in the table `pupils`. Four roles want something from it:

1. `bus_driver` reads the name and the bus stop, and nothing else.
2. `kitchen` reads the name and the allergy, and nothing else.
3. `photo_wall` shows names on a big screen in the school. It reads the view `photo_names`. This view has one column, `name`, and it contains only the children with `photo_ok`. The role can't read the table itself.
4. `parents_page` reads the columns `id`, `name`, `parent_phone` and `photo_ok`. It can change only `parent_phone` and `photo_ok`.

And tomorrow, somebody will add a new column. Nobody of these four may read it then.

## Setup

```sql
create table pupils (
  id           int primary key,
  name         text not null,
  class        text not null,
  address      text not null,
  bus_stop     text not null,
  parent_phone text not null,
  allergy      text,
  photo_ok     boolean not null default false
);
insert into pupils values
  (1, 'Asha', '4a', 'Mill Lane 4',   'Mill Lane',   '7001', null,   true),
  (2, 'Babu',   '4a', 'Bell Street 9', 'Bell Street', '7002', 'nuts', false),
  (3, 'Geeta', '4b', 'Track Road 1',  'Station',     '7003', null,   true),
  (4, 'Sonu', '4b', 'Boat Lane 7',   'Lake',        '7004', 'milk', false),
  (5, 'Usha',  '4a', 'Goat Path 2',   'Hill',        '7005', null,   true);

create role bus_driver login;
create role kitchen login;
create role photo_wall login;
create role parents_page login;

grant select on pupils to bus_driver, kitchen, photo_wall;
grant select, update on pupils to parents_page;
```

## Starter

```sql
-- Lata's command from this morning
revoke select (address) on pupils from bus_driver;

-- 1 · the bus driver

-- 2 · the kitchen

-- 3 · the photo wall

-- 4 · the page for the parents

-- What can the driver see? (Change this query when the star doesn't work any more)
set role bus_driver;
select * from pupils order by id;
reset role;
```

## Check

```js
// Runs one question under another name
const as = async (who, sql) => { await q("reset role"); await q(`set role ${who}`); try { return await q(sql); } finally { await q("reset role"); } };
const no = async (who, sql) => { await q("reset role"); await q(`set role ${who}`); try { return await fails(sql); } finally { await q("reset role"); } };
// The columns of the table that a role can use
const open = async (who, right = "select") => { await q("reset role"); return (await q(`select attname::text as n from pg_attribute where attrelid = 'pupils'::regclass and attnum > 0 and not attisdropped and has_column_privilege('${who}', 'pupils', attname, '${right}') order by attname`)).map((r) => r.n); };

test("The driver reads the name and the bus stop", async () => {
  equal((await as("bus_driver", "select name, bus_stop from pupils order by name")).length, 5, "The driver doesn't see five children with name and bus stop.");
});

test("The driver reads nothing else", async () => {
  equal(await open("bus_driver"), ["bus_stop", "name"], "These columns are open for the driver. Only bus_stop and name should be.");
});

test("The kitchen reads the name and the allergy, and nothing else", async () => {
  equal(await open("kitchen"), ["allergy", "name"], "These columns are open for the kitchen. Only allergy and name should be.");
});

test("The photo wall shows only children with a yes", async () => {
  await q("reset role");
  let r;
  await q("update pupils set photo_ok = false where id = 3");
  try { r = await as("photo_wall", "select * from photo_names order by name"); }
  finally { await q("reset role"); await q("update pupils set photo_ok = true where id = 3"); }
  equal(r, [{ name: "Asha" }, { name: "Usha" }], "Geeta's parents have just taken their yes back. The view should show Asha and Usha, with the column name only.");
});

test("The photo wall can't read the table", async () => {
  equal(await open("photo_wall"), [], "These columns of the table are still open for the photo wall.");
  ok(await no("photo_wall", "select name from pupils"), "The photo wall can still read the table itself.");
});

test("The parents can change the telephone number and the yes", async () => {
  await as("parents_page", "update pupils set parent_phone = '7009', photo_ok = true where id = 2");
  const r = await q("select parent_phone, photo_ok from pupils where id = 2");
  await q("update pupils set parent_phone = '7002', photo_ok = false where id = 2");
  equal(r, [{ parent_phone: "7009", photo_ok: true }], "The page for the parents must be able to save both fields.");
});

test("The parents can't change or read anything else", async () => {
  equal(await open("parents_page", "update"), ["parent_phone", "photo_ok"], "The page can change these columns. Only parent_phone and photo_ok should be open.");
  equal(await open("parents_page"), ["id", "name", "parent_phone", "photo_ok"], "The page can read these columns. Only id, name, parent_phone and photo_ok should be open.");
});

test("A new column is closed for all four", async () => {
  await q("reset role");
  const readers = [];
  await q("alter table pupils add column doctor text");
  try { for (const w of ["bus_driver", "kitchen", "photo_wall", "parents_page"]) if ((await open(w)).includes("doctor") || (await open(w, "update")).includes("doctor")) readers.push(w); }
  finally { await q("reset role"); await q("alter table pupils drop column doctor"); }
  equal(readers, [], "Somebody has added the column doctor, and these roles can use it at once.");
});
```

## Hint 1

Lata's command changes nothing. The driver has a right for the whole table, and you can't make that smaller with one column. First take the whole right away: `revoke select on pupils from bus_driver;`. Then name the columns: `grant select (…) on pupils to …`.

## Hint 2

The photo wall needs a window: `create view photo_names as select name from pupils where photo_ok;`. Then the role needs the right for the view, and it loses the right for the table. The view uses the rights of its owner, so it still works.

## Hint 3

Reading and changing are two rights. Take both away from `parents_page`: `revoke select, update on pupils from parents_page;`. Then grant `select (…)` with four columns, and `update (…)` with two. The page needs `id` for reading, because it asks for it in `where id = 2`.

## Solution

```sql
-- 1 · the bus driver
revoke select on pupils from bus_driver;
grant select (name, bus_stop) on pupils to bus_driver;

-- 2 · the kitchen
revoke select on pupils from kitchen;
grant select (name, allergy) on pupils to kitchen;

-- 3 · the photo wall
create view photo_names with (security_barrier = true) as
  select name from pupils where photo_ok;
revoke select on pupils from photo_wall;
grant select on photo_names to photo_wall;

-- 4 · the page for the parents
revoke select, update on pupils from parents_page;
grant select (id, name, parent_phone, photo_ok) on pupils to parents_page;
grant update (parent_phone, photo_ok) on pupils to parents_page;

set role bus_driver;
select name, bus_stop from pupils order by name;
reset role;
```

## Why it works

A right for the table is one single right, for all columns, also for those of next year. That's why Lata's `revoke` for one column found nothing to take away. After the whole right is gone, each role has a list of names, and everything that isn't on the list stays closed. The last test adds a column, and nobody can read it.

The query at the end now sorts by `name`. With `order by id`, it would stop, because sorting needs the right to the column, too.

The photo wall needs an answer and not a column: who has said yes? So it gets a window. It looks with the eyes of its owner. That's why the wall doesn't need any right for the table.

And one thing doesn't change with all these commands: the paper on the window of the bus. The driver may read the names. What he does with them is a talk between Lata and him.

## Try next

The allergy is very private. Move it into a table of its own, `allergies (pupil_id, what)`, and give it only to the kitchen. Which column of `pupils` does the kitchen need then, so that it can put both together? And does the driver notice anything?
