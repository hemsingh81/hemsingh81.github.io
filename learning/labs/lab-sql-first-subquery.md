---
title: Nobody is missing, says the list
kind: sql
topic: Data
level: Easy
minutes: 20
read: sql-subqueries
summary: Find the school uniforms that nobody has fetched, count the reminders for each one, and show the newest reminder.
---

## Story

Five school uniforms are ready at Station. Everybody who fetches one signs in a book. At seven in the evening, Pankaj wants to go home. He opens the list "not fetched yet", and it's empty. "All gone!" he says, and he turns off the light. But there are three parcels on the shelf behind him. He sees them only because his key falls down. "The list says that nobody is missing," he tells Neha on the phone. "So who are these three for?" Neha thinks of the driver. He brought new cloth this morning, and he signed in the same book.

## Your task

1. Run the starter. Then look at the tables: `select * from uniforms;`, `select * from signatures;` and `select * from reminders;`.
2. Repair the query, so that it shows each uniform that nobody has fetched. The driver's signature is correct. Don't delete or change it.
3. Repair the column `reminders`: how many reminders were sent for this uniform? If there were none, show 0.
4. Add a column `newest` with the text of the newest reminder. That's the one with the highest `id`. If there's none, the field stays empty.
5. Show the columns `id`, `child`, `reminders` and `newest`, sorted by `id`.

## Setup

```sql
create table uniforms (id int primary key, child text not null);
create table signatures (
  id         int  primary key,
  uniform_id int  references uniforms,        -- empty: the signature is for something else
  signed_by  text not null
);
create table reminders (
  id         int  primary key,
  uniform_id int  not null references uniforms,
  text       text not null
);

insert into uniforms values
  (401, 'Raju'), (402, 'Lata'), (403, 'Shyam'), (404, 'Asha'), (405, 'Geeta');
insert into signatures values
  (1, 401, 'Mother of Raju'),
  (2, null, 'Driver, new cloth'),
  (3, 404, 'Asha');
insert into reminders values
  (1, 402, 'Your uniform is ready.'),
  (2, 404, 'Your uniform is ready.'),
  (3, 402, 'School begins on Monday!'),
  (4, 405, 'Your uniform is ready.');
```

## Starter

```sql
-- Work here
select u.id, u.child,
       (select count(*)
        from reminders
        where uniform_id = id) as reminders
from uniforms u
where u.id not in (select uniform_id from signatures)
order by u.id;
```

## Check

```js
const line = (id) => rows.find((r) => Number(r.id) === id);

test("The list isn't empty any more", async () => {
  ok(rows.length > 0, "There are still no rows. Which value in the inner list is empty?");
});

test("Exactly the three uniforms on the shelf are there", async () => {
  equal(rows.map((r) => Number(r.id)), [402, 403, 405], "Lata, Shyam and Geeta haven't fetched their uniforms. Each one stands there once, sorted by the id.");
});

test("The reminders are counted for each uniform", async () => {
  ok(line(402) && line(403) && line(405), "A uniform is missing.");
  equal([402, 403, 405].map((i) => Number(line(i).reminders)), [2, 0, 1], "Lata got two reminders, Shyam none and Geeta one. Which id does the inner query look at?");
});

test("The newest reminder is beside it", async () => {
  ok(line(402) && line(403) && line(405), "A uniform is missing.");
  equal([402, 403, 405].map((i) => line(i).newest ?? null), ["School begins on Monday!", null, "Your uniform is ready."], "Show the text with the highest id. For Shyam, the field stays empty.");
});

test("The driver's signature is still there", async () => {
  equal(Number((await q("select count(*) as n from signatures"))[0].n), 3, "Don't delete a signature. Repair the query.");
});
```

## Hint 1

There are two mistakes, and neither gives an error. One is in `where`. The other one is in the count.

## Hint 2

`not in` with an empty field in the list is never true. Ask in another way: is there **no signature** with this uniform's number?

## Hint 3

In the count, `id` has no short name in front. The database looks inside first, and `reminders` has its own `id`. Write `r.uniform_id = u.id`. For `newest`, take the same inner query with `order by r.id desc limit 1`.

## Solution

```sql
select u.id, u.child,
       (select count(*)
        from reminders r
        where r.uniform_id = u.id) as reminders,
       (select r.text
        from reminders r
        where r.uniform_id = u.id
        order by r.id desc
        limit 1)                   as newest    -- only one value may come back
from uniforms u
where not exists (select 1
                  from signatures s
                  where s.uniform_id = u.id)     -- the driver's empty field does no harm
order by u.id;
```

## Why it works

The driver's signature has an empty `uniform_id`. For `not in`, that's a value that could be anything. So the database can't promise that 402 isn't in the list, and it leaves out every row. `not exists` looks for a signature with the number 402. It finds none, and that's enough.

The count was wrong in a different way. In `uniform_id = id`, both columns came from `reminders`. The database compared each reminder with its own number, and that never fits. So every count was 0, and it looked like a normal answer. With `u.id`, it's clear that the number comes from the uniform.

The count and the newest text stand in `select`. There, a subquery adds one value for each row. So Lata has two reminders and still only one line.

## Try next

Use `left join reminders` instead of the two inner queries. How many lines does Lata get? And what would you have to do to get back to one?
