---
title: Lata turns her bag inside out
kind: sql
topic: Data
level: Easy
minutes: 20
read: sql-windows
summary: Find out who has each locker key now, also when a key moved twice in the same minute, and show how often it moved.
---

## Story

The swimming pool has four lockers and one book. Everybody who takes a key or gives it back is written into it, with the time. At closing time, Sonu at the desk makes a list: who has which key now? The list says that Lata still has key 4. Lata turns her bag inside out on the floor. There's a towel, an apple and a bus ticket, but no key. "I gave it back at once!" she says. "The door of that locker doesn't close." Sonu looks at the wall behind the desk. Key 4 hangs on its hook. So why does the list say something else?

## Your task

1. Look at the book first: `select * from key_book order by id;`. The `id` grows with each new line.
2. Run the starter. It shows only one line. Repair it, so that there's one line for each locker: the **newest** one.
3. When two lines of a locker have the same time, the one with the higher `id` is newer.
4. Add a column `moves`: how many lines does this locker have in the whole book?
5. Show the columns `locker`, `who`, `action` and `moves`, sorted by `locker`.

## Setup

```sql
create table key_book (
  id       int  primary key,
  locker   int  not null,
  who      text not null,
  action   text not null,       -- 'took' or 'gave back'
  noted_at time not null
);

insert into key_book values
  (1, 1, 'Asha',  'took',      '09:10'),
  (2, 2, 'Raju',  'took',      '09:15'),
  (3, 1, 'Asha',  'gave back', '10:40'),
  (4, 3, 'Geeta', 'took',      '11:00'),
  (5, 3, 'Geeta', 'gave back', '12:30'),
  (6, 3, 'Shyam', 'took',      '12:30'),
  (7, 4, 'Lata',  'took',      '12:45'),
  (8, 4, 'Lata',  'gave back', '12:45'),
  (9, 1, 'Usha',  'took',      '14:20');
```

## Starter

```sql
-- Work here
with numbered as (
  select locker, who, action,
         row_number() over (order by noted_at desc) as rn
  from key_book
)
select locker, who, action
from numbered
where rn = 1
order by locker;
```

## Check

```js
const line = (n) => rows.find((r) => Number(r.locker) === n);

test("There's one line for each locker", async () => {
  equal(rows.map((r) => Number(r.locker)), [1, 2, 3, 4], "Each of the four lockers should be there once, sorted by the number of the locker.");
});

test("The newest line is right for lockers 1 and 2", async () => {
  ok(line(1) && line(2), "Locker 1 or 2 is missing.");
  equal([1, 2].map((n) => line(n).who + " " + line(n).action), ["Usha took", "Raju took"], "Look at the order inside over. The newest line should get number 1.");
});

test("Two lines in the same minute: the higher id wins", async () => {
  ok(line(3) && line(4), "Locker 3 or 4 is missing.");
  equal([3, 4].map((n) => line(n).who + " " + line(n).action), ["Shyam took", "Lata gave back"], "Lockers 3 and 4 have two lines with the same time. Which one is newer?");
});

test("The moves of each locker are counted", async () => {
  ok(rows.length === 4, "First, there should be four lines.");
  equal(rows.map((r) => Number(r.moves)), [3, 1, 3, 2], "Count all lines of the locker in the book, not only the one that you show.");
});
```

## Hint 1

At the moment, all lines of the book get one common row of numbers. Each locker needs its own. Which two words cut the rows into groups?

## Hint 2

If two lines are equal in the `order by`, the database may take any of them first. Add a second column that is never equal.

## Hint 3

`count(*) over (partition by locker)` counts the lines of a locker and keeps them all. But where do you write it? After `where rn = 1`, only one line of each locker is left.

## Solution

```sql
with numbered as (
  select locker, who, action,
         row_number() over (partition by locker
                            order by noted_at desc, id desc) as rn,   -- the id decides in the same minute
         count(*) over (partition by locker) as moves                 -- before the filter
  from key_book
)
select locker, who, action, moves
from numbered
where rn = 1
order by locker;
```

## Why it works

`partition by locker` gives each locker its own numbers. So each locker has a line with number 1, and four lines come back.

Lata took key 4 and gave it back in the same minute. In the `order by`, both lines were equal, and the database happened to take "took" first. It could also have been the other one. With `id desc` as the second column, the choice is always clear. The same is true for locker 3: Geeta gave the key back, and Shyam took it at once.

The count stands in the first step. There, all nine lines are still in the window. In the last `select`, `where` has already thrown away the older lines, and each locker would have only one move.

## Try next

How long did each key hang on its hook before somebody took it again? Use `lag(noted_at)` with the same `partition by`, and keep only the lines with "took".
