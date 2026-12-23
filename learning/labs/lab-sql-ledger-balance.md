---
title: The rule that comes one line too early
kind: sql
topic: Domain
level: Hard
minutes: 30
read: fin-ledger, db-concurrency
summary: Let the database refuse a booking whose lines don't sum to zero, but check only when the booking is complete.
---

## Story

In Seema's ledger, each booking has two or more lines, and together they must be zero: minus on one account, plus on another. Last month a repair script saved only one half of a booking. Rahul now writes a trigger that checks the sum. His test inserts both lines with one command, and it works. On Tuesday the change goes live, and suddenly no payment can be saved. The app writes the lines one after the other. After the first line, the sum is never zero. The rule is correct, but it is checked too early. And Rahul finds a second hole: a line can still be deleted.

## Your task

The lines of one booking have the same `booking_id`. Amounts are whole paise.

1. When a transaction ends, the lines of each booking that it touched must sum to 0. If not, the whole transaction is refused.
2. Inside the transaction, the lines may come one after the other, in any order.
3. The rule is also true when a line is changed, deleted, or moved to another booking.

## Setup

```sql
create table entries (
  id         int generated always as identity primary key,
  booking_id int  not null,
  account    text not null,
  paise      int  not null check (paise <> 0)
);

insert into entries (booking_id, account, paise) values
  (1, 'bank',   -50000), (1, 'rent',  50000),
  (2, 'bank',   -11800), (2, 'goods', 10000), (2, 'tax', 1800),
  (3, 'cash',    -2500), (3, 'tea',    2500);
```

## Starter

```sql
create function booking_must_balance() returns trigger language plpgsql as $$
begin
  if (select sum(paise) from entries where booking_id = new.booking_id) <> 0 then
    raise exception 'Booking % is not balanced', new.booking_id;
  end if;
  return null;
end $$;

-- Runs directly after each insert. Is this the right moment?
create trigger check_balance
  after insert on entries
  for each row execute function booking_must_balance();

-- The test of Rahul: both lines in one command. It works.
insert into entries (booking_id, account, paise) values
  (4, 'bank', -700), (4, 'post', 700);

select booking_id, sum(paise) as total, count(*) as lines
from entries
group by booking_id
order by booking_id;
```

## Check

```js
const line = (id, account, paise) => `insert into entries (booking_id, account, paise) values (${id}, '${account}', ${paise});`;
const lines = async (id) => (await q(`select account, paise from entries where booking_id = ${id} order by id`)).map((r) => `${r.account} ${r.paise}`);

test("The app can write the lines of a booking one after the other", async () => {
  const e = await fails(`begin; ${line(20, "bank", -900)} ${line(20, "goods", 500)} ${line(20, "tax", 400)} commit;`);
  ok(!e, `Three lines with the sum 0 were refused. PostgreSQL says: ${e}`);
  equal(await lines(20), ["bank -900", "goods 500", "tax 400"], "The lines of booking 20.");
});

test("Half a booking is refused, and nothing of it stays", async () => {
  ok(await fails(`begin; ${line(21, "bank", -900)} ${line(21, "goods", 850)} commit;`), "The lines -900 and 850 were saved together.");
  ok(await fails(line(22, "bank", -900)), "A single line was saved without a partner.");
  equal([await lines(21), await lines(22)], [[], []], "Lines of refused bookings are in the table.");
});

test("A good booking doesn't save a bad one in the same transaction", async () => {
  ok(await fails(`begin; ${line(23, "bank", -100)} ${line(24, "bank", -300)} ${line(24, "rent", 300)} commit;`), "Booking 23 has only one line, but the transaction was accepted.");
});

test("A line can't be deleted or changed alone", async () => {
  ok(await fails("delete from entries where booking_id = 2 and account = 'tax'"), "The tax line of booking 2 is gone, and the sum isn't 0 any more.");
  ok(await fails("update entries set paise = 60000 where booking_id = 1 and account = 'rent'"), "One line of booking 1 has a new amount, and the sum isn't 0 any more.");
});

test("A line can't move away and leave a wrong booking behind", async () => {
  const e = await fails(`begin; ${line(25, "bank", -2500)} update entries set booking_id = 25 where booking_id = 3 and account = 'tea'; commit;`);
  ok(e, "Booking 25 is fine, but the old booking 3 now has only one line.");
});

test("A complete booking can still be corrected or removed", async () => {
  const e = await fails("begin; update entries set paise = -55000 where booking_id = 1 and account = 'bank'; update entries set paise = 55000 where booking_id = 1 and account = 'rent'; commit;");
  ok(!e, `Both lines of booking 1 changed together and sum to 0, but this was refused. PostgreSQL says: ${e}`);
  const d = await fails("delete from entries where booking_id = 2");
  ok(!d, `All lines of booking 2 were removed together, but this was refused. PostgreSQL says: ${d}`);
});
```

## Hint 1

PostgreSQL can wait with a check until `commit`. Foreign keys can do it with the words `deferrable initially deferred`. There is a kind of trigger that knows these words too.

## Hint 2

It is the `create constraint trigger`. It is always `after` and `for each row`, and it can listen to `insert or update or delete`. In a delete there is no `new` row, only `old`. Which bookings must you check when a line moves from booking 3 to booking 25?

## Hint 3

Write `after insert or update or delete on entries deferrable initially deferred for each row execute function ...`. In the function, check both ids: `where booking_id in (new.booking_id, old.booking_id) group by booking_id having sum(paise) <> 0`. A missing row gives NULL there, and this does no harm.

## Solution

```sql
create function booking_must_balance() returns trigger language plpgsql as $$
declare
  wrong int;
begin
  -- An update can touch two bookings: the old one and the new one.
  select booking_id into wrong
  from entries
  where booking_id in (new.booking_id, old.booking_id)
  group by booking_id
  having sum(paise) <> 0
  limit 1;

  if found then
    raise exception 'Booking % is not balanced', wrong;
  end if;
  return null;
end $$;

create constraint trigger check_balance
  after insert or update or delete on entries
  deferrable initially deferred               -- wait until commit
  for each row execute function booking_must_balance();

insert into entries (booking_id, account, paise) values
  (4, 'bank', -700), (4, 'post', 700);

select booking_id, sum(paise) as total, count(*) as lines
from entries
group by booking_id
order by booking_id;
```

## Why it works

Some rules are about one row, for example "the amount isn't 0". A `check` is good for them. This rule is about several rows together, and it can only be true at the end. So the check must wait for `commit`. If it fails there, everything of this transaction is taken back.

In C#, this means that the error comes from `Commit`, not from the insert. With EF Core, `SaveChanges` opens a transaction itself, so the error comes from there.

SQL Server has no deferred checks. There, teams often write bookings only through one stored procedure. Many ledgers also forbid `update` and `delete` completely: a mistake is repaired with a second booking in the other direction. The trigger runs once for each line, so put an index on `booking_id`.

## Try next

Take the rights for `update` and `delete` away from the role of the app. Which parts of your function do you still need?
