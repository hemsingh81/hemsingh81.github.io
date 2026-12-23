---
title: Two meetings, one room, and no equal start time
kind: sql
topic: Data
level: Hard
minutes: 30
read: db-concurrency, db-postgres-scale
summary: Make it impossible to book a room for two overlapping times, with a rule inside the database.
---

## Story

Sarah, an important client, comes to the office at 10:30. Room 1 is booked for her. But when Kavita opens the door, another team is sitting there. They booked the room from 10:00 to 11:00. The booking service has a unique index on the room and the start time, and everybody thought that this is enough. It only stops two bookings that **start** at the same minute. Vivek could add a search before each insert. But two requests at the same moment would both find a free room. He wants a rule in the database that understands time from start to end.

## Your task

1. Two **active** bookings of the same room must never overlap in time. Use an exclusion constraint on the table `bookings`, so that it is also safe for two requests at the same moment.
2. A meeting may start at the minute when the one before ends.
3. Other rooms and cancelled bookings don't block.
4. A booking must end after it starts. Refuse a booking with a length of zero.

## Setup

```sql
create table bookings (
  id        int generated always as identity primary key,
  room      int       not null,
  starts_at timestamp not null,
  ends_at   timestamp not null,
  booked_by text      not null,
  status    text      not null default 'active' check (status in ('active', 'cancelled'))
);

insert into bookings (room, starts_at, ends_at, booked_by, status) values
  (1, '2026-05-04 09:00', '2026-05-04 10:00', 'Kavita', 'active'),
  (1, '2026-05-04 10:00', '2026-05-04 11:00', 'Vivek',  'active'),      -- directly after Kavita
  (1, '2026-05-04 13:00', '2026-05-04 15:00', 'Anita',  'cancelled'),
  (1, '2026-05-04 14:00', '2026-05-04 15:00', 'Pooja',  'active'),
  (2, '2026-05-04 09:30', '2026-05-04 10:30', 'Rohan',  'active');
```

## Starter

```sql
-- This rule only compares the start times.
create unique index one_booking_per_start
  on bookings (room, starts_at)
  where status = 'active';

-- PostgreSQL knows ranges, for example tsrange(starts_at, ends_at).
-- The operator && is true when two ranges overlap.
-- An exclusion constraint has this form:
--   alter table ... add constraint ... exclude using gist ( <range> with &&, ... )
-- The extension btree_gist isn't installed here. So a gist index can compare
-- ranges, but no plain numbers. int4range(room, room, '[]') is a range
-- that holds only one number: the room.

select room, starts_at::time as starts, ends_at::time as ends, booked_by, status
from bookings
order by room, starts_at;
```

## Check

```js
const book = (room, from, to, who = "Neha", status = "active") => fails(
  `insert into bookings (room, starts_at, ends_at, booked_by, status) values (${room}, '2026-05-04 ${from}', '2026-05-04 ${to}', '${who}', '${status}')`);
const works = (e, what) => ok(!e, `${what} PostgreSQL says: ${e}`);

test("A booking that starts in the middle of another one is refused", async () => {
  ok(await book(1, "10:30", "11:30"), "Room 1 is in use until 11:00, but a booking from 10:30 was accepted.");
  ok(await book(2, "10:00", "11:00"), "Room 2 is in use until 10:30, but a booking from 10:00 was accepted.");
});

test("Longer and shorter bookings over the same time are refused", async () => {
  ok(await book(1, "08:00", "12:00"), "A booking from 08:00 to 12:00 lies over two meetings, but it was accepted.");
  ok(await book(1, "09:15", "09:45"), "A booking from 09:15 to 09:45 lies inside of another meeting, but it was accepted.");
});

test("A meeting may start when the one before ends", async () => {
  works(await book(1, "11:00", "12:00"), "Room 1 is free from 11:00 to 12:00.");
});

test("Another room is free at the same time", async () => {
  works(await book(3, "10:00", "11:00"), "Room 3 has no bookings at all.");
});

test("A cancelled booking doesn't block, but it can't come back later", async () => {
  works(await book(1, "13:00", "14:00"), "The booking of Anita is cancelled, so 13:00 is free.");
  works(await book(1, "09:00", "11:00", "Neha", "cancelled"), "A cancelled booking may overlap.");
  ok(await fails("update bookings set status = 'active' where booked_by = 'Anita'"), "Anita's old booking is active again, but the room is taken.");
});

test("A booking must end after it starts", async () => {
  ok(await book(4, "10:00", "10:00"), "A booking from 10:00 to 10:00 was accepted.");
  ok(await book(4, "10:00", "09:00"), "A booking from 10:00 to 09:00 was accepted.");
});

test("The rule is an exclusion constraint", async () => {
  const r = await q("select conname from pg_constraint where contype = 'x' and conrelid = 'bookings'::regclass");
  ok(r.length > 0, "The table has no exclusion constraint. A search before the insert, also in a trigger, isn't safe for two requests at the same moment.");
});
```

## Hint 1

A unique index refuses rows with **equal** values. An exclusion constraint refuses two rows when **all** its comparisons are true. Here there are two comparisons: the same room, and times that overlap.

## Hint 2

Write two parts, each with `&&`: the room as a small range and the time as a `tsrange`. A `tsrange` includes its start but not its end, so 10:00 to 11:00 and 11:00 to 12:00 don't overlap. For the status, add `where (status = 'active')` at the end, as in a partial index.

## Hint 3

`exclude using gist (int4range(room, room, '[]') with &&, tsrange(starts_at, ends_at) with &&) where (status = 'active')`. The range from 10:00 to 10:00 is empty, and an empty range overlaps with nothing. So task 4 needs its own rule: `check (ends_at > starts_at)`.

## Solution

```sql
alter table bookings
  add constraint ends_after_start check (ends_at > starts_at),

  add constraint no_overlap exclude using gist (
    int4range(room, room, '[]')  with &&,   -- the same room
    tsrange(starts_at, ends_at)  with &&    -- and a time that overlaps
  ) where (status = 'active');              -- cancelled bookings don't count

select room, starts_at::time as starts, ends_at::time as ends, booked_by, status
from bookings
order by room, starts_at;
```

## Why it works

For each new row, PostgreSQL searches the index for a row where both comparisons are true. If another request is adding such a row at this moment, the second one waits for its result. So there is no gap between "look" and "save", also with many servers.

With the extension `btree_gist` you can write `room with =`, which is easier to read. Most managed PostgreSQL services offer it, but check the current docs. PostgreSQL 18 also has `without overlaps` for unique keys.

In C#, catch the error code 23P01 and answer "This room was just booked". SQL Server has no exclusion constraint. There, search and insert in one transaction with a lock on the room.

## Try next

The cleaning team needs 15 minutes after each meeting. Change the constraint so that this time is blocked too.
