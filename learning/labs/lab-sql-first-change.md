---
title: Every child has a birthday today
kind: sql
topic: Data
level: Easy
minutes: 25
read: sql-change
summary: Repair a table in which one missing line has given every child the same birthday, and don't lose the children who are new since the last copy.
---

## Story

In a small school, the computer prints a birthday card for each child on the right day. This morning, the printer doesn't stop. There's a card for everybody! At the desk, the children stand in a long line and laugh. Yesterday evening, Sonu from the office wanted to correct the birthday of one girl, Lata. He forgot one line. Now all children were born on the same day. There's a copy of the table from yesterday at noon. "Then put the copy back," says the head teacher, "and it's done." But yesterday afternoon, two new children came to the school. In the copy, they don't exist.

## Your task

1. Look first: `select * from children order by id;` and `select * from children_noon order by id;`.
2. Bring back the old birthdays from the copy `children_noon`. Change nothing else: the classes are right as they are.
3. Lata (id 2) was the one that Sonu wanted to correct. Her right birthday is `2017-03-14`.
4. The two new children aren't in the copy. Their paper forms say: Babu (id 7) `2018-01-30`, Usha (id 8) `2016-09-05`.
5. Shyam (id 9) is in the table by mistake. He's a teacher, not a child. Take his row away.

## Setup

```sql
create table children (
  id       int  primary key,
  name     text not null,
  class    text not null,
  birthday date not null
);

create table children_noon (
  id       int  primary key,
  name     text not null,
  class    text not null,
  birthday date not null
);

insert into children_noon values
  (1, 'Asha',  'A', '2016-04-02'),
  (2, 'Lata',  'A', '2017-03-13'),
  (3, 'Raju',  'B', '2016-11-20'),
  (4, 'Geeta', 'B', '2017-07-08'),
  (5, 'Radha', 'A', '2016-12-31'),
  (6, 'Raju',  'A', '2017-05-19');

insert into children values
  (1, 'Asha',  'A', '2017-03-14'),
  (2, 'Lata',  'A', '2017-03-14'),
  (3, 'Raju',  'C', '2017-03-14'),
  (4, 'Geeta', 'B', '2017-03-14'),
  (5, 'Radha', 'A', '2017-03-14'),
  (6, 'Raju',  'A', '2017-03-14'),
  (7, 'Babu',  'B', '2017-03-14'),
  (8, 'Usha',  'A', '2017-03-14'),
  (9, 'Shyam', 'A', '2017-03-14');
```

## Starter

```sql
-- Work here
begin;

-- the head teacher's idea: put the whole copy back
delete from children;
insert into children select * from children_noon;

commit;

select id, name, class, birthday::text
from children
order by id;
```

## Check

```js
const day = async (id) => (await q(`select birthday::text as b from children where id = ${id}`)).map((r) => r.b)[0];

test("The old birthdays are back", async () => {
  equal([await day(1), await day(3), await day(4), await day(5), await day(6)], ["2016-04-02", "2016-11-20", "2017-07-08", "2016-12-31", "2017-05-19"], "Compare the birthdays with the copy from noon. Which row belongs to which?");
});

test("Lata has her corrected birthday", async () => {
  equal(await day(2), "2017-03-14", "The copy holds Lata's old, wrong birthday. Her correction must come after the repair.");
});

test("The two new children are still there, with the right birthday", async () => {
  const r = await q("select id, birthday::text as b from children where id in (7, 8) order by id");
  equal(r.map((x) => `${x.id} ${x.b}`), ["7 2018-01-30", "8 2016-09-05"], "Babu and Usha aren't in the copy. Whoever puts the whole copy back loses them.");
});

test("Your changes are saved, not only tried", async () => {
  const r = await q("select pg_current_xact_id_if_assigned()::text as open");
  ok(!r[0].open, "There's still an open transaction. What saves it for everybody?");
});

test("Nothing else has changed", async () => {
  const r = await q("select id, class from children where id <= 6 order by id");
  equal(r.map((x) => `${x.id} ${x.class}`), ["1 A", "2 A", "3 C", "4 B", "5 A", "6 A"], "One child moved to another class in the afternoon. The copy doesn't know that. Bring back only the birthday.");
});

test("Shyam's row is gone, and only his", async () => {
  const r = await q("select id from children order by id");
  equal(r.map((x) => Number(x.id)), [1, 2, 3, 4, 5, 6, 7, 8], "There should be eight children, and no teacher.");
});
```

## Hint 1

The starter deletes everything and puts the copy back. Take these two lines out. You only want to change one column in rows that are already there. Which command does that?

## Hint 2

`update children c set birthday = n.birthday from children_noon n where ...` takes the new values from a second table. The `where` must say which rows belong together. Two children are called Raju, so the name isn't enough.

## Hint 3

After that, there are three small updates, each with a `where` on the `id`: Lata, Babu and Usha. At the end, there's one `delete`, and it needs a `where`, too.

## Solution

```sql
begin;

-- only the damaged column, and only rows that the copy knows
update children c
set birthday = n.birthday
from children_noon n
where n.id = c.id;

-- the correction that Sonu wanted to make
update children set birthday = '2017-03-14' where id = 2;

-- the new children: from the paper forms
update children set birthday = '2018-01-30' where id = 7;
update children set birthday = '2016-09-05' where id = 8;

-- a row that was a mistake from the beginning
delete from children where id = 9;

commit;

select id, name, class, birthday::text
from children
order by id;
```

## Why it works

The first command joins both tables on the `id` and sets only one column. So Raju (id 3) keeps his new class C, which the copy doesn't know. With the name in place of the `id`, both boys called Raju would find two partners, and the database would take one of them by chance.

The order of the steps matters. The copy also brings back Lata's old, wrong birthday. So her correction has to come after the repair.

Babu and Usha aren't in the copy. The first command doesn't find a partner for them and leaves them alone. Their birthdays come from paper, because no other place knows them.

And Shyam's row? He never was a child of this school, so there's nothing to remember. His row can go.

## Try next

Write a query that finds every child whose class is different in the copy and in the table. Then add `returning id, name` to your first `update`, and compare the number of rows with what you expected.
