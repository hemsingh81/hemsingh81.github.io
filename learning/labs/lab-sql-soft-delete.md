---
title: The deleted user who came back twice
kind: sql
topic: Data
level: Medium
minutes: 20
read: db-indexing, db-cloud-migrations
summary: Let a deleted user register again, but never allow two active accounts for one email address.
---

## Story

In Anjali's app, a deleted user isn't really removed. The row stays, and `deleted_at` gets a date. A user can register again later. For years, a unique index on `(email, deleted_at)` made sure that nobody has two active accounts. Last month the team moved from SQL Server to PostgreSQL. The same index was created without any error. Now Pankaj from support has a strange case. Usha deleted her account, came back, and has two active accounts. Her orders are in one, her points in the other. The index is there, but it doesn't stop anything. Anjali must find the difference between the two databases.

## Your task

1. One email address can have only one **active** account. An account is active when `deleted_at` is NULL.
2. Capital letters make no difference: `Geeta@example.com` and `geeta@example.com` are the same address.
3. After a delete, the address is free for a new account. One address can have many deleted accounts.
4. Don't change or remove any row.

## Setup

```sql
create table users (
  id         int generated always as identity primary key,
  email      text not null,
  name       text not null,
  deleted_at timestamp                -- NULL means: the account is active
);

insert into users (email, name, deleted_at) values
  ('geeta@example.com', 'Geeta', null),
  ('usha@example.com',  'Usha',  '2026-02-01 10:00'),   -- support closed both accounts of Usha
  ('Usha@example.com',  'Usha',  '2026-03-15 18:30'),
  ('raju@example.com',  'Raju',  null),
  ('babu@example.com',  'Babu',  '2026-01-20 09:00');
```

## Starter

```sql
-- Copied from the old SQL Server database. There it worked.
create unique index one_active_account
  on users (email, deleted_at);

select id, email, deleted_at::text
from users
order by lower(email), id;
```

## Check

```js
const register = (email) => fails(`insert into users (email, name) values ('${email}', 'Test')`);
const works = (e, what) => ok(!e, `${what} PostgreSQL says: ${e}`);

test("The five old rows are unchanged", async () => {
  const r = await q("select email, deleted_at is null as active from users where id <= 5 order by id");
  equal(r.map((x) => `${x.email} ${x.active}`), ["geeta@example.com true", "usha@example.com false", "Usha@example.com false", "raju@example.com true", "babu@example.com false"], "The old rows changed.");
});

test("A second active account for one address is refused", async () => {
  ok(await register("raju@example.com"), "Raju has an active account, but the same address could register again.");
  works(await register("lata@example.com"), "Lata is new and must be able to register.");
  ok(await register("lata@example.com"), "Lata could register two times.");
});

test("Capital letters don't make a new address", async () => {
  ok(await register("Geeta@Example.com"), "Geeta@Example.com could register, although geeta@example.com is active.");
});

test("A deleted user can register again, but only once", async () => {
  works(await register("usha@example.com"), "Usha has only deleted accounts, so her address is free.");
  ok(await register("usha@example.com"), "Usha came back and now has two active accounts.");
});

test("One address can be deleted several times", async () => {
  works(await register("asha@example.com"), "Asha is new.");
  works(await fails("update users set deleted_at = '2026-04-01 08:00' where email = 'asha@example.com' and deleted_at is null"), "Asha deletes her account.");
  works(await register("asha@example.com"), "Asha registers again.");
  works(await fails("update users set deleted_at = '2026-04-02 08:00' where email = 'asha@example.com' and deleted_at is null"), "Asha deletes her account a second time.");
});

test("An old account can't come back when the address is taken", async () => {
  works(await register("babu@example.com"), "Babu's old account is deleted, so he can register.");
  ok(await fails("update users set deleted_at = null where id = 5"), "Babu's old account is active again, next to his new one.");
});
```

## Hint 1

For active accounts, the second column of the index is always NULL. NULL means "not known". Does PostgreSQL see two unknown values as equal? Run `select null = null;` and look.

## Hint 2

The date isn't part of the rule. The rule is: among the active accounts, each address appears once. So the index needs only active accounts. A `where` at the end of an index makes a partial index.

## Hint 3

An index can also hold the result of a function. `on users (lower(email))` compares the addresses in small letters. Put both ideas together: `create unique index ... on users (lower(email)) where deleted_at is null`.

## Solution

```sql
create unique index one_active_account
  on users (lower(email))          -- capital letters don't matter
  where deleted_at is null;        -- only active accounts are in the index

select id, email, deleted_at::text
from users
order by lower(email), id;
```

## Why it works

The standard rule of SQL is: NULL isn't equal to NULL. PostgreSQL follows it in a unique index, so any number of rows `(raju@example.com, NULL)` is allowed. SQL Server treats NULLs as equal in a unique index, so there the old index worked. Its text comparison usually ignores capital letters too. PostgreSQL's doesn't.

PostgreSQL 15 and newer also have `unique nulls not distinct`, which acts like SQL Server. The partial index says more clearly what you mean, and it stays small.

In EF Core, write the condition with `HasFilter("deleted_at is null")`, and hide deleted rows with a global query filter. When you move a database, don't only test that the scripts run. Test also that forbidden data is refused.

## Try next

Search for an active user with `where lower(email) = 'geeta@example.com' and deleted_at is null` and look at `explain`. Then ask yourself: when must personal data really be deleted?
