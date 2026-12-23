---
title: Insert or update stock in one statement
kind: sql
topic: Data
level: Easy
minutes: 20
read: db-cloud-migrations, de-vector-pipelines
summary: Add a delivery to the stock with one safe statement, also when the product is new.
---

## Story

Vivek builds the service that counts the stock of each shop. When a delivery arrives, the product can be new in this shop, or it can be there already. His first code asked "is the row there?" and then did an insert or an update. When two deliveries arrived at the same moment, both saw no row, and one of them failed. So he changed it to "insert, and do nothing if it is there". The errors stopped, but now it is worse: the second delivery is silently lost. The shop has 60 boxes of tea and the system says 40.

## Your task

1. Repair the function `receive_stock`. When the shop doesn't have the product, it inserts a row with the given quantity.
2. When the row is there already, it **adds** the quantity to the old one and sets `updated_at` to `now()`.
3. It returns the new quantity in both cases.
4. Use one `insert` statement, with no `select` before it. Leave `first_seen` as it is.

## Setup

```sql
create table stock (
  shop       text not null,
  sku        text not null,          -- the product number
  qty        int  not null check (qty >= 0),
  first_seen timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (shop, sku)
);

insert into stock (shop, sku, qty, first_seen, updated_at) values
  ('Pune',  'TEA-1',    40, '2026-01-05', '2026-01-05'),
  ('Pune',  'COFFEE-1', 15, '2026-01-05', '2026-01-05'),
  ('Delhi', 'TEA-1',     8, '2026-02-01', '2026-02-01');
```

## Starter

```sql
create function receive_stock(p_shop text, p_sku text, p_qty int)
returns int
language sql
as $$
  insert into stock (shop, sku, qty)
  values (p_shop, p_sku, p_qty)
  on conflict (shop, sku) do nothing     -- the second delivery is lost here
  returning qty;
$$;

select receive_stock('Pune', 'TEA-1', 20) as new_quantity;
```

## Check

```js
const qty = async (shop, sku) => (await q(`select qty from stock where shop = '${shop}' and sku = '${sku}'`))[0]?.qty;
const receive = async (shop, sku, n) => (await q(`select receive_stock('${shop}', '${sku}', ${n}) as n`))[0].n;

test("A delivery is added to the stock that is there", async () => {
  const before = await qty("Pune", "COFFEE-1");
  await receive("Pune", "COFFEE-1", 10);
  equal(await qty("Pune", "COFFEE-1"), before + 10, "The coffee in Pune is wrong after a delivery of 10.");
});

test("A new product gets a new row", async () => {
  await receive("Delhi", "SUGAR-1", 5);
  equal(await qty("Delhi", "SUGAR-1"), 5, "The new product has the wrong quantity.");
});

test("The function returns the new quantity", async () => {
  equal([await receive("Indore", "TEA-1", 5), await receive("Indore", "TEA-1", 5)], [5, 10], "Two deliveries of 5 gave wrong answers.");
});

test("A delivery to one shop doesn't change another shop", async () => {
  const before = await qty("Delhi", "TEA-1");
  await receive("Pune", "TEA-1", 3);
  equal(await qty("Delhi", "TEA-1"), before, "The tea in Delhi changed.");
});

test("An update changes updated_at and keeps first_seen", async () => {
  await receive("Pune", "COFFEE-1", 1);
  const [r] = await q("select first_seen = '2026-01-05' as old_first, updated_at > '2026-01-05' as new_update from stock where shop = 'Pune' and sku = 'COFFEE-1'");
  ok(r.new_update, "updated_at still has the old date.");
  ok(r.old_first, "first_seen must not change.");
});

test("It is one insert statement that handles both cases", async () => {
  const text = sql.replace(/--.*$/gm, "");
  ok(/on\s+conflict/i.test(text), "Handle the existing row inside the insert. Two steps aren't safe when two deliveries arrive together.");
  ok(!/\bselect\b[^;]*\bfrom\s+stock\b/i.test(text), "Don't look into the table first: another delivery can come between the two steps.");
});
```

## Hint 1

The words `on conflict (shop, sku)` are already right. Only the action after them is wrong: `do nothing`.

## Hint 2

The other action is `do update set ...`. Inside it you have two rows: `stock` is the row that is there, and `excluded` is the row that you tried to insert.

## Hint 3

The new quantity is the old one plus the delivered one: `stock.qty + excluded.qty`. Set `updated_at = now()` after a comma in the same `set`.

## Solution

```sql
create function receive_stock(p_shop text, p_sku text, p_qty int)
returns int
language sql
as $$
  insert into stock (shop, sku, qty)
  values (p_shop, p_sku, p_qty)
  on conflict (shop, sku) do update
    set qty        = stock.qty + excluded.qty,   -- old + delivered
        updated_at = now()
  returning qty;
$$;

select receive_stock('Pune', 'TEA-1', 20) as new_quantity;
```

## Why it works

PostgreSQL tries the insert. If the primary key is there already, it locks the existing row and does the update instead. Another delivery for the same row waits a moment and then adds to the new value. There is no time between "look" and "write" in which something can go wrong. This is often called an upsert. It needs a unique rule on the columns, here the primary key.

EF Core has no direct method for it, so many teams use `ExecuteSqlInterpolatedAsync` for this one statement. One warning: adding isn't safe to repeat. If a message queue delivers the same message twice, the stock is counted twice. Then save the id of each delivery too, in the same transaction.

## Try next

Write `set qty = excluded.qty` and run it. Watch which check fails. This version is correct for another job: a full count of the shop, where the new number replaces the old one.
