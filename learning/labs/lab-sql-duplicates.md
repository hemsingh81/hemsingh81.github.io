---
title: Clean double rows and keep them away
kind: sql
topic: Data
level: Medium
minutes: 25
read: de-elt-medallion, db-schema-migrations
summary: Delete double contacts, keep the newest of each, and add a rule so that they never come back.
---

## Story

Before a big sale, the team sends one email to each contact. Some people get three. Kavya reads the angry answers. The import program had run several times, and nobody had told the database that an email address may exist only once. Some addresses also differ only in big and small letters. Rohan already wrote a script to delete the double rows. Rahul looks at it before it runs, and this is lucky: it keeps the **oldest** row, so all new phone numbers would be lost. And without a rule in the table, the double rows would be back after the next import.

## Your task

1. Keep one row for each email address. Big and small letters don't matter: `Asha@mail.test` and `asha@mail.test` are the same.
2. Keep the row with the newest `updated_at`. When two are equal, keep the higher `id`.
3. Then add a rule to the table that refuses the same address a second time, also with other letters.

## Setup

```sql
create table contacts (
  id         int primary key,
  email      text not null,
  phone      text,
  updated_at date not null
);

insert into contacts values
  (1, 'asha@mail.test',   '111', '2026-01-01'),
  (2, 'babu@mail.test',   '222', '2026-05-01'),
  (3, 'Asha@mail.test',   '333', '2026-04-01'),
  (4, 'babu@mail.test',   '444', '2026-02-01'),
  (5, 'geeta@mail.test',  '555', '2026-03-01'),
  (6, 'raju@mail.test',   '666', '2026-03-03'),
  (7, 'raju@mail.test',   '777', '2026-03-03'),
  (8, 'ASHA@mail.test',   '888', '2026-02-01');
```

## Starter

```sql
-- 1. Rohan's script: it keeps the oldest row, and it sees big letters as different
delete from contacts
where id not in (
  select min(id) from contacts group by email
);

-- 2. The rule that keeps double rows away goes here

select * from contacts order by id;
```

## Check

```js
const add = (id, email) => fails(`insert into contacts values (${id}, '${email}', '000', '2026-06-01')`);
const phone = async (email) => (await q(`select phone from contacts where lower(email) = '${email}'`)).map((r) => r.phone);

test("Each address is there once", async () => {
  const r = await q("select lower(email) as e, count(*) as n from contacts where id <= 8 group by 1 order by 1");
  equal(r.map((x) => `${x.e} ${Number(x.n)}`), ["asha@mail.test 1", "babu@mail.test 1", "geeta@mail.test 1", "raju@mail.test 1"], "The addresses are wrong.");
});

test("The newest row of each address is kept", async () => {
  equal(await phone("asha@mail.test"), ["333"], "The phone number of Asha is wrong.");
  equal(await phone("babu@mail.test"), ["222"], "The phone number of Babu is wrong. A high id doesn't always mean a new row.");
});

test("With the same date, the higher id is kept", async () => {
  equal(await phone("raju@mail.test"), ["777"], "The phone number of Raju is wrong.");
});

test("The same address is refused", async () => {
  ok(await add(101, "geeta@mail.test"), "The table accepted geeta@mail.test a second time.");
});

test("The same address with other letters is refused", async () => {
  ok(await add(102, "Geeta@Mail.test"), "The table accepted Geeta@Mail.test, which is the same address.");
});

test("A new address is accepted", async () => {
  { const e = await add(103, "usha@mail.test"); ok(!e, `A new address must work. PostgreSQL says: ${e}`); }
});
```

## Hint 1

Give each row a number inside its group: 1 for the row that stays, 2 and more for the others. Then delete all rows with a number above 1.

## Hint 2

`row_number() over (partition by lower(email) order by updated_at desc, id desc)` gives these numbers. Use it in a subquery and delete by `id`.

## Hint 3

For the rule, a normal unique constraint on `email` sees `Asha` and `asha` as different. A unique index can be on an expression: put `lower(email)` in the brackets. Create it after the delete.

## Solution

```sql
-- 1. Number the rows of each address, the newest gets 1. Delete the rest.
delete from contacts
where id in (
  select id
  from (
    select id,
           row_number() over (
             partition by lower(email)
             order by updated_at desc, id desc
           ) as n
    from contacts
  ) numbered
  where n > 1
);

-- 2. From now on the database refuses a double address
create unique index ux_contacts_email on contacts (lower(email));

select * from contacts order by id;
```

## Why it works

`row_number()` gives exactly one row in each group the number 1, so exactly one row stays. The sorting is where you write the business decision, and it is worth asking the business about it. The unique index makes the result permanent. It protects against every program, also against two imports at the same time.

In production, be careful. First run the inner `select` and let somebody check the list. Save the deleted rows in another table. Look for other tables that point to the deleted ids, and change them to the row that stays. On a big table, delete in small groups. Then do the delete and the index in one transaction, so no new double row comes in between. In EF Core this belongs in a migration.

## Try next

Think of a harder case: the newest row has no phone number, but an older one has. Add an `update` before the delete that sets the phone of row 3 to `null`. Then change your script so that it keeps the newest number that isn't empty.
