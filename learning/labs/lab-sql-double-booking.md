---
title: Two people, one seat
kind: sql
topic: Data
level: Medium
minutes: 25
read: db-concurrency, sd-coordination, db-postgres-scale
summary: Let the database refuse a second booking of the same seat, and still allow a cancelled seat to be sold again.
---

## Story

Anjali's team sells seats for theatre shows. The code looks if a seat is free and then saves the booking. On the evening of a popular show, Geeta and Raju press "Book" for seat A4 in the same second. Both requests see a free seat. Both save. At the door, two people stand in front of one chair, and support has to pay the money back. A lock in the C# code didn't help, because the service runs on six servers. Anjali decides that the database must give the guarantee. Her first index has a mistake, and also cancelled bookings need a thought.

## Your task

1. Change the index so that one seat of one show can have only one **active** booking, no matter who books.
2. A cancelled booking doesn't block the seat: another person can buy it. Many cancelled bookings for one seat are fine.
3. The same seat number in another show is free.
4. Don't delete or change any booking.

## Setup

```sql
create table bookings (
  id       int generated always as identity primary key,
  show_id  int  not null,
  seat     text not null,
  customer text not null,
  status   text not null default 'active' check (status in ('active', 'cancelled'))
);

insert into bookings (show_id, seat, customer, status) values
  (7, 'A1', 'Asha',  'active'),
  (7, 'A2', 'Sonu',  'cancelled'),
  (7, 'A2', 'Lata',  'active'),       -- bought after Sonu cancelled
  (7, 'A3', 'Babu',  'active'),
  (8, 'A1', 'Shyam', 'active');
```

## Starter

```sql
-- This index was meant to stop double bookings. It doesn't.
create unique index one_seat_one_booking
  on bookings (show_id, seat, customer);

select show_id, seat, customer, status
from bookings
order by show_id, seat, id;
```

## Check

```js
const book = (show, seat, who, status = "active") =>
  fails(`insert into bookings (show_id, seat, customer, status) values (${show}, '${seat}', '${who}', '${status}')`);

test("A second person can't book the same seat", async () => {
  { const e = await book(7, "A4", "Geeta"); ok(!e, `The first booking of A4 must work. PostgreSQL says: ${e}`); }
  ok(await book(7, "A4", "Raju"), "Raju got seat A4 too. Now two people have one chair.");
});

test("The same seat in another show is free", async () => {
  { const e = await book(9, "A1", "Usha"); ok(!e, `Seat A1 of show 9 is free, but the booking was refused. PostgreSQL says: ${e}`); }
});

test("A cancelled seat can be sold again", async () => {
  await book(7, "B1", "Radha");
  await q("update bookings set status = 'cancelled' where show_id = 7 and seat = 'B1'");
  { const e = await book(7, "B1", "Usha"); ok(!e, `Radha cancelled B1, but Usha can't buy it. PostgreSQL says: ${e}`); }
});

test("A seat can have many cancelled bookings", async () => {
  { const e = await book(7, "B2", "Geeta", "cancelled"); ok(!e, `The first cancelled booking must work. PostgreSQL says: ${e}`); }
  { const e = await book(7, "B2", "Geeta", "cancelled"); ok(!e, `A second cancelled booking of the same person was refused. PostgreSQL says: ${e}`); }
});

test("A cancelled booking can't come back when the seat is sold", async () => {
  ok(await fails("update bookings set status = 'active' where show_id = 7 and seat = 'A2' and customer = 'Sonu'"),
    "Sonu's old booking is active again, but Lata has the seat.");
});

test("The first five bookings are unchanged", async () => {
  const r = await q("select customer, status from bookings where id <= 5 order by id");
  equal(r.map((x) => `${x.customer} ${x.status}`), ["Asha active", "Sonu cancelled", "Lata active", "Babu active", "Shyam active"], "The old bookings changed.");
});
```

## Hint 1

A unique index refuses a row when **all** its columns are equal to those of another row. Geeta and Raju have different names. Is the customer part of the rule?

## Hint 2

When you remove `customer`, PostgreSQL says that it can't create the index, because seat A2 of show 7 is there twice. That is correct: one of the two is cancelled. The index must not look at cancelled rows.

## Hint 3

An index can have a `where` at the end. Then it has only the rows that match. This is called a partial index: `create unique index ... on ... (...) where ...`.

## Solution

```sql
-- Only active bookings are in the index, so only they must be unique.
create unique index one_seat_one_booking
  on bookings (show_id, seat)
  where status = 'active';

select show_id, seat, customer, status
from bookings
order by show_id, seat, id;
```

## Why it works

When two inserts with the same key arrive together, the second waits until the first is finished. If the first commits, the second gets an error. This works for any number of servers, because all of them use one index. A check in code has always a small gap between "look" and "save".

In C#, catch the `DbUpdateException`, look for the PostgreSQL error code 23505 (unique violation), and tell the person "This seat was just sold". It is a normal answer, not a server fault. For bookings with a start and an end time, such as meeting rooms, PostgreSQL has exclusion constraints, which refuse ranges that overlap. SQL Server has the same idea of a partial index with the name "filtered index".

## Try next

Add a third status `held` for a seat in the shopping cart. Change the index so that `held` and `active` both block the seat. Then think: who frees the seat when the person closes the browser?
