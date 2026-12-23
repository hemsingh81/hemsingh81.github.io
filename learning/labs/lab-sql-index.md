---
title: Find one parcel in 50,000
kind: sql
topic: Data
level: Easy
minutes: 20
read: db-indexing, db-execution-plans
summary: Give a slow lookup the right index, and let the same index stop double tracking codes.
---

## Story

Rahul looks after the parcel database. A customer types a tracking code on the website and waits. In the test system the page was quick, because there were 200 parcels. In production there are far more, and every search reads the complete table. On Monday morning hundreds of people search at the same time, the disk is busy, and other pages become slow too. Then support found a second problem: two parcels had the same tracking code, so a customer saw the address of another person. Rahul wants one small change that repairs both.

## Your task

1. Run the starter once. Look at the plan: `Seq Scan` means PostgreSQL reads every row.
2. Add an index on the table `parcels`, so that a search by `tracking_code` doesn't read the complete table.
3. The same index must also refuse a second parcel with the same `tracking_code`.
4. Don't add an index that this search doesn't need.

## Setup

```sql
create table parcels (
  id            int primary key,
  tracking_code text not null,
  city          text not null,
  status        text not null
);

insert into parcels
select g,
       'PX-' || lpad(g::text, 7, '0'),
       (array['Pune', 'Delhi', 'Jaipur', 'Lucknow', 'Indore'])[1 + g % 5],
       case when g % 10 = 0 then 'on the way' else 'delivered' end
from generate_series(1, 50000) g;

analyze parcels;
```

## Starter

```sql
-- 1. Your index goes here. This one doesn't help the search:
create index ix_parcels_status on parcels (status);

-- 2. The search from the website. Don't change it.
explain (costs off)
select id, city, status
from parcels
where tracking_code = 'PX-0031337';
```

## Check

```js
const search = (code) => `select id, city, status from parcels where tracking_code = '${code}'`;

test("The search uses an index and not the complete table", async () => {
  const p = await plan(search("PX-0031337"));
  ok(!p.includes("Seq Scan"), "PostgreSQL still reads every row of parcels. Look at the column in the WHERE line.");
});

test("The search still finds the right parcel", async () => {
  equal((await q(search("PX-0031337"))).map((r) => r.id), [31337], "The search for PX-0031337 gave wrong ids.");
});

test("A second parcel with the same code is refused", async () => {
  const e = await fails("insert into parcels values (900001, 'PX-0000042', 'Pune', 'delivered')");
  ok(e, "The database accepted PX-0000042 a second time.");
});

test("A parcel with a new code is accepted", async () => {
  { const e = await fails("insert into parcels values (900002, 'PX-9000002', 'Pune', 'delivered')"); ok(!e, `A new code must work. PostgreSQL says: ${e}`); }
});

test("There is only one index besides the primary key", async () => {
  const n = await q("select 1 from pg_index where indrelid = 'parcels'::regclass and not indisprimary");
  equal(n.length, 1, "Each index makes every insert slower, so keep only the one you need.");
});
```

## Hint 1

An index helps when it begins with the column that you search by. Which column is in the `where` line?

## Hint 2

The index in the starter is on `status`. The search never uses `status`. Replace that line, don't add a second one.

## Hint 3

PostgreSQL has a kind of index that also refuses double values. You write one more word between `create` and `index`.

## Solution

```sql
-- One index does two jobs: a quick search, and no double codes.
create unique index ux_parcels_tracking_code on parcels (tracking_code);

explain (costs off)
select id, city, status
from parcels
where tracking_code = 'PX-0031337';
```

## Why it works

A B-tree index is a sorted copy of the column with a pointer to each row. PostgreSQL goes from the top of the tree to the right page in 2 or 3 steps, and doesn't read the other 49,999 rows. "Unique" adds a rule: before each insert, the database looks in the same tree for the value. So the rule costs almost nothing extra.

In Entity Framework Core you write `HasIndex(p => p.TrackingCode).IsUnique()`, and the migration creates this index. On a busy production table, use `create index concurrently`, so that writes don't have to wait. An index isn't free: each insert must also change the index.

## Try next

Search with `where status = 'delivered'` after you add an index on `status`. 9 of 10 parcels have this value. Watch the plan: PostgreSQL ignores your index, because reading the complete table is cheaper.
