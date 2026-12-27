---
title: Tonight's list has forgotten two people
kind: sql
topic: Data
level: Easy
minutes: 20
read: sql-select
summary: Write your first real query, with a filter, an order and brackets, and find the rows that an empty date hides.
---

## Story

Silai Ghar has three tailor shops. Every afternoon, Kavya prints tonight's list: everybody whose order is due today or late. Then she calls each person on it. On Friday, a bride calls the shop. Her dress has been ready for days, but nobody told her. She isn't on the list. Neha, the junior developer, looks at the query behind it. It runs without an error, and every row on the list is right. Still, two people are missing. Neha has twenty minutes before the next list is printed.

## Your task

1. Run the starter and count the rows. Then look at the whole table with `select * from orders;`.
2. Change the query, so that the list has every order that isn't collected and that is due on or before 13 November 2026, **or** has no promised date yet.
3. Show the columns `id`, `customer`, `status` and `promised_on`.
4. The oldest date comes first, and orders without a date come last. If two dates are equal, the smaller `id` comes first.

## Setup

```sql
create table orders (
  id          int  primary key,
  customer    text not null,
  shop        text not null,
  garment     text not null,
  status      text not null,
  price       int  not null,
  promised_on date
);
insert into orders values
  (101, 'Raju',  'Old Market', 'Suit',    'collected', 4200, '2026-11-02'),
  (102, 'Lata',  'Lake Road',  'Blouse',  'ready',      650, '2026-11-12'),
  (103, 'Usha',  'Station',    'Kurta',   'stitching',  900, '2026-11-14'),
  (104, 'Geeta', 'Lake Road',  'Lehenga', 'ready',     7800, null),
  (105, 'Babu',  'Old Market', 'Suit',    'stitching', 4200, '2026-11-13'),
  (106, 'Asha',  'Station',    'Blouse',  'ready',      650, '2026-11-13'),
  (107, 'Raju',  'Old Market', 'Kurta',   'cutting',    900, '2026-11-20'),
  (108, 'Radha', 'Lake Road',  'Lehenga', 'stitching', 6900, '2026-11-13'),
  (109, 'Shyam', 'Station',    'Shirt',   'ready',      800, '2026-11-11'),
  (110, 'Geeta', 'Old Market', 'Blouse',  'collected',  650, '2026-10-28'),
  (111, 'Sonu',  'Old Market', 'Shirt',   'cutting',    800, null),
  (112, 'Lata',  'Old Market', 'Kurta',   'ready',      900, '2026-11-13'),
  (113, 'Usha',  'Station',    'Blouse',  'collected',  650, null);
```

## Starter

```sql
-- Work here
select id, customer, status, promised_on
from orders
where status <> 'collected'
  and promised_on <= '2026-11-13';
```

## Check

```js
const ids = rows.map((r) => Number(r.id));

test("Everybody who is due today or late is on the list", async () => {
  ok([102, 105, 106, 108, 109, 112].every((n) => ids.includes(n)), "An order with a date up to 13 November is missing.");
});

test("Orders without a date are on the list too", async () => {
  ok(ids.includes(104) && ids.includes(111), "Geeta (104) and Sonu (111) aren't on the list.");
});

test("Nobody is called about something they have already collected", async () => {
  ok(ids.length > 0 && !ids.some((n) => [101, 110, 113].includes(n)), "A collected order is on the list. Which part of your question belongs together?");
});

test("Orders for a later day stay away", async () => {
  ok(ids.length > 0 && !ids.includes(103) && !ids.includes(107), "An order for a later day is on the list.");
});

test("The oldest date is first, no date is last", async () => {
  equal(ids, [109, 102, 105, 106, 108, 112, 104, 111], "The order of the rows isn't right yet.");
});

test("The list has the four columns", async () => {
  equal(Object.keys(rows[0] || {}).sort(), ["customer", "id", "promised_on", "status"], "The columns of the list are different.");
});
```

## Hint 1

Which orders aren't in the list, although they aren't collected? Look at their promised date. What does the database answer when it compares "nothing" with a date?

## Hint 2

`promised_on = null` never finds a row. There are special words for this question: `is null`. Join it to the date test with `or`.

## Hint 3

`and` goes before `or`. Without brackets, a collected order without a date comes back too. Put both date tests in one pair of brackets. Then add `order by` with two columns.

## Solution

```sql
select id, customer, status, promised_on
from orders
where status <> 'collected'
  and (promised_on <= '2026-11-13' or promised_on is null)   -- one question about the date
order by promised_on, id;                                    -- the id decides when dates are equal
```

## Why it works

`where` keeps a row only when the test is true. For an empty date, the test is neither true nor false. It's unknown. So the row is left out, and there's no error. That's why the list looked fine for so long.

The brackets matter as well. Order 113 is collected and has no date. Without brackets, the database reads "not collected and due, or no date at all", and this order comes back.

PostgreSQL puts empty values last when you sort upwards. Azure SQL and SQL Server put them first. There you can sort by `case when promised_on is null then 1 else 0 end` before the date.

At work, this happens with every optional column: a birthday, an end date, a second phone number.

## Try next

Count the rows with a date up to 13 November, and the rows with a later date. Why don't the two numbers add up to 13?
