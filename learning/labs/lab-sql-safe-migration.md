---
title: Two versions of the app, one table
kind: sql
topic: Data
level: Medium
minutes: 30
read: db-schema-migrations, db-cloud-migrations
summary: Split one column into two while the old version of the app is still running and still writing.
---

## Story

The table `branches` has one column `place` with texts such as "Pune, Maharashtra". Reports need the city and the state alone. Amit adds two columns and fills them for all rows. But the new version of the app goes out slowly, one server after the other. For two hours, old servers still run, and they know only `place`. When they change a branch, the new columns keep the old city. And for some rows, the state is wrong from the beginning. The next day, a report sends a delivery for Jaipur to Pune. Amit needs a table that is correct for both versions at the same time.

## Your task

The text before the first comma is `city`, the text after it is `state`, both without spaces at the ends. Without a comma, `state` is NULL.

1. Keep the column `place` and its values. Add `city` and `state`.
2. Fill both columns for all rows that exist already.
3. The old version writes only `place`. When it adds or changes a branch, the database fills `city` and `state`.
4. The new version writes all three columns. Its values for `city` and `state` win.

## Setup

```sql
create table branches (
  id    int primary key,
  name  text not null,
  place text not null
);

insert into branches values
  (1, 'Branch 1', 'Pune, Maharashtra'),
  (2, 'Branch 2', 'Bengaluru, Karnataka'),
  (3, 'Branch 3', 'Kochi,Kerala'),            -- no space after the comma
  (4, 'Branch 4', 'New Delhi'),               -- no comma
  (5, 'Branch 5', 'Jaipur , Rajasthan');      -- a space too much
```

## Starter

```sql
-- 1. New columns
alter table branches
  add column city  text,
  add column state text;

-- 2. New rows
create function split_place() returns trigger language plpgsql as $$
begin
  new.city  := split_part(new.place, ',', 1);
  new.state := split_part(new.place, ',', 2);
  return new;
end $$;

create trigger split_place_trigger
  before insert on branches
  for each row execute function split_place();

-- 3. Rows that exist already
update branches
set city  = split_part(place, ', ', 1),
    state = split_part(place, ', ', 2);

select id, place, city, state from branches order by id;
```

## Check

```js
const row = async (id) => { const r = (await q(`select place, city, state from branches where id = ${id}`))[0] || {}; return [r.place, r.city, r.state]; };
const run = async (t, what) => { const e = await fails(t); ok(!e, `${what} PostgreSQL says: ${e}`); };

test("The old column is still there and unchanged", async () => {
  const r = await q("select place from branches where id <= 5 order by id");
  equal(r.map((x) => x.place), ["Pune, Maharashtra", "Bengaluru, Karnataka", "Kochi,Kerala", "New Delhi", "Jaipur , Rajasthan"], "The values of place changed.");
});

test("All existing rows have a clean city and state", async () => {
  const r = await q("select city, state from branches where id <= 5 order by id");
  equal(r.map((x) => [x.city, x.state]), [["Pune", "Maharashtra"], ["Bengaluru", "Karnataka"], ["Kochi", "Kerala"], ["New Delhi", null], ["Jaipur", "Rajasthan"]], "City and state of the five rows.");
});

test("The old version adds a branch", async () => {
  await run("insert into branches (id, name, place) values (6, 'Branch 6', 'Surat, Gujarat'), (7, 'Branch 7', 'Chandigarh')", "The old version can't add a branch any more.");
  equal([(await row(6)).slice(1), (await row(7)).slice(1)], [["Surat", "Gujarat"], ["Chandigarh", null]], "City and state of the new branches 6 and 7.");
});

test("The old version moves a branch to another city", async () => {
  await run("update branches set place = 'Jaipur, Rajasthan' where id = 1", "The old version can't change a branch any more.");
  equal(await row(1), ["Jaipur, Rajasthan", "Jaipur", "Rajasthan"], "Branch 1 moved, but the three columns don't fit together.");
});

test("The new version adds a branch, and its values win", async () => {
  await run("insert into branches (id, name, place, city, state) values (8, 'Branch 8', 'New Delhi', 'New Delhi', 'Delhi')", "The new version can't add a branch.");
  equal(await row(8), ["New Delhi", "New Delhi", "Delhi"], "The new version sent city and state, but other values were saved.");
});

test("The new version changes a branch, and its values win", async () => {
  await run("update branches set place = 'Panaji', city = 'Panaji', state = 'Goa' where id = 2", "The new version can't change a branch.");
  equal(await row(2), ["Panaji", "Panaji", "Goa"], "The new version sent city and state, but other values were saved.");
  await run("update branches set state = 'Delhi' where id = 4", "The new version can't add the state.");
  await run("update branches set name = 'Main branch' where id = 4", "The old version can't change the name.");
  equal(await row(4), ["New Delhi", "New Delhi", "Delhi"], "Only the name of branch 4 changed, but its city or state is different now.");
});
```

## Hint 1

Two small things first. `trim(...)` removes spaces at both ends. `nullif(x, '')` turns an empty text into NULL. Use them at both places, or let the trigger function be the only place with this logic.

## Hint 2

The trigger must also run `before insert or update`. But then it also runs when the new version writes. How can the function see that it is the old version? The old version never touches `city` and `state`.

## Hint 3

Compare the new row with the old row. Split only when `new.place is distinct from old.place`, and `new.city is not distinct from old.city`, and the same for `state`. In an insert, all values of `old` are NULL, so the same condition works there too.

## Solution

```sql
alter table branches
  add column city  text,      -- may be NULL, so old inserts still work
  add column state text;

create function split_place() returns trigger language plpgsql as $$
begin
  -- Only place is new, city and state are untouched: this is the old version.
  if new.place is distinct from old.place
     and new.city  is not distinct from old.city
     and new.state is not distinct from old.state then
    new.city  := trim(split_part(new.place, ',', 1));
    new.state := nullif(trim(split_part(new.place, ',', 2)), '');
  end if;
  return new;
end $$;

-- First the trigger, then the old rows. So no row can slip through.
create trigger split_place_trigger
  before insert or update on branches
  for each row execute function split_place();

update branches
set city  = trim(split_part(place, ',', 1)),
    state = nullif(trim(split_part(place, ',', 2)), '')
where city is null;

select id, place, city, state from branches order by id;
```

## Why it works

This is the first step of "expand and contract". You only add things, so both versions can work. When no old server runs any more, the new version reads the new columns. Much later, you remove the trigger and `place`. Until that last step, you can always go back.

The order matters. If you fill the old rows first and add the trigger later, rows written in between stay wrong.

On a big table, fill the rows in small groups, each in its own transaction, or you hold locks for a long time. Set a short `lock_timeout` before `alter table`, because even a quick change must wait for running queries, and all others wait behind it. In EF Core, put the steps into separate migrations, and check the SQL with `dotnet ef migrations script`.

## Try next

Write the last step, "contract". Which query proves that no old version is writing any more?
