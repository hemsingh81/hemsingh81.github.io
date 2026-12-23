---
title: The second save must not win silently
kind: sql
topic: Data
level: Easy
minutes: 20
read: db-concurrency, net-efcore, sd-coordination
summary: Use a version number, so that two people who edit the same product can't destroy each other's change.
---

## Story

Two people work with the same product page. At 10:00 both open "Steel bottle" and see the price 500. Kavya corrects the price to 450 and saves. One minute later Mohan saves 550, but his page still shows the old data. Kavya's change is gone, and nobody gets a message. Customers pay the wrong price for a day. The team first wanted to lock the row while somebody edits. But people open a page and go to lunch, and then everybody waits. Amit chooses another way: each row has a version number, and a save is accepted only when the number is still the same.

## Your task

1. Repair the function `save_price`. It must change the price only when the row still has the version that the person has seen (`p_version`).
2. A good save makes `version` one higher and returns the new version.
3. When the version is old, nothing changes and the function returns `null`.

## Setup

```sql
create table products (
  id      int  primary key,
  name    text not null,
  price   int  not null,
  version int  not null default 1
);

insert into products (id, name, price) values
  (1, 'Steel bottle', 500),
  (2, 'Lunch box',    300),
  (3, 'Tea glass',     80);
```

## Starter

```sql
create function save_price(p_id int, p_price int, p_version int)
returns int
language sql
as $$
  update products
  set price = p_price
  where id = p_id          -- the last save always wins
  returning version;
$$;

-- Both people have seen version 1 of the lunch box
select save_price(2, 280, 1) as first_save;
select save_price(2, 350, 1) as second_save;   -- must be null
```

## Check

```js
const save = async (id, price, version) => (await q(`select save_price(${id}, ${price}, ${version}) as v`))[0].v;
const row = async (id) => (await q(`select price, version from products where id = ${id}`))[0];

test("A save with the right version changes the price", async () => {
  equal(await save(1, 450, 1), 2, "The function must return the new version.");
  equal(await row(1), { price: 450, version: 2 }, "The row of product 1 is wrong.");
});

test("A save with an old version returns null", async () => {
  const { version } = await row(1);
  equal(await save(1, 550, version - 1), null, "The person had old data.");
});

test("A save with an old version changes nothing", async () => {
  const before = await row(1);
  await save(1, 999, before.version - 1);
  equal(await row(1), before, "The refused save has changed the row.");
});

test("After reading the row again, the save works", async () => {
  const { version } = await row(1);
  equal(await save(1, 550, version), version + 1, "The version from a new read must be accepted.");
  equal((await row(1)).price, 550, "The price is wrong.");
});

test("Your two saves of the lunch box: only the first one counts", async () => {
  equal(await row(2), { price: 280, version: 2 }, "The lunch box is wrong.");
});

test("Other products don't change", async () => {
  equal(await row(3), { price: 80, version: 1 }, "The tea glass changed.");
});
```

## Hint 1

The update needs one more condition. Which number does the person bring back from the page, and with which column do you compare it?

## Hint 2

Add `and version = p_version` to the `where`. When no row matches, the update changes nothing and `returning` gives nothing, so the function returns `null`.

## Hint 3

The condition alone isn't enough. If the number never changes, the second save also finds version 1. Set `version = version + 1` in the same update.

## Solution

```sql
create function save_price(p_id int, p_price int, p_version int)
returns int
language sql
as $$
  update products
  set price   = p_price,
      version = version + 1        -- every good save makes a new version
  where id = p_id
    and version = p_version        -- only if nobody was quicker
  returning version;
$$;

select save_price(2, 280, 1) as first_save;
select save_price(2, 350, 1) as second_save;   -- null: the data was old
```

## Why it works

The check and the change are one statement. When two updates come at the same moment, the second waits for the first, then looks at the new version, finds no match and changes nothing. No row is locked while a person thinks. This is called optimistic locking: you hope for no conflict, and you notice when there is one.

EF Core does this for you. Mark the property as a concurrency token, and a save with an old version throws a `DbUpdateConcurrencyException`. SQL Server has `rowversion` for it, and with PostgreSQL you can use the system column `xmin`. In an HTTP API the version travels as an `ETag`, and an old one gets the answer 412. Show the person the new data and let them decide.

## Try next

Call the function with a product that doesn't exist. It also returns `null`. How can the caller know the difference between "not found" and "somebody was quicker"? Change the function so that it does.
