---
title: Keep the old address
kind: sql
topic: Data
level: Hard
minutes: 30
read: de-elt-medallion, de-interview-tier1, sa-m17
summary: Save a customer's move as a new row with dates, so that old reports stay correct.
---

## Story

Nisha looks after the sales reports. In June, Asha moved from Pune to Jaipur, and the system replaced her city. After that, all her old orders counted for Jaipur. The report for March, which the board had already seen, now had different numbers. The CIO, Anita, asked which report was the right one, and nobody could answer. Nisha wants to keep the history: one row for each address, with a start date and an end date. In data work this is called a slowly changing dimension of type 2. The table has the right columns already, but the function still replaces the city.

## Your task

Repair the function `move_customer(p_id, p_city, p_on)`. A row is open when its `valid_to` is `null`.

1. Close the open row: set its `valid_to` to the day of the move, `p_on`.
2. Add a new open row with the new city and `valid_from` = `p_on`.
3. When the city is the same as now, change nothing.
4. A customer who isn't in the table yet gets a first row.

## Setup

```sql
create table customer_history (
  customer_id int  not null,
  city        text not null,
  valid_from  date not null,
  valid_to    date,                 -- null = this address is valid now
  primary key (customer_id, valid_from)
);

create table sales (
  id          int primary key,
  customer_id int  not null,
  sold_on     date not null,
  total       int  not null
);

insert into customer_history values
  (1, 'Pune',  '2025-01-01', null),
  (2, 'Delhi', '2025-01-01', null),
  (3, 'Indore', '2025-01-01', null);

insert into sales values
  (1, 1, '2026-03-10', 1000),
  (2, 1, '2026-06-15', 400),     -- on the day of the move
  (3, 1, '2026-08-01', 700),
  (4, 2, '2026-03-12', 300);
```

## Starter

```sql
create function move_customer(p_id int, p_city text, p_on date)
returns void
language sql
as $$
  -- This replaces the city, and the history is lost.
  update customer_history
  set city = p_city
  where customer_id = p_id
    and valid_to is null;
$$;

select move_customer(1, 'Jaipur', '2026-06-15');

select * from customer_history order by customer_id, valid_from;
```

## Check

```js
const history = async (id) => (await q(`select city, valid_from::text as f, valid_to::text as t from customer_history
  where customer_id = ${id} order by valid_from`)).map((r) => `${r.city} ${r.f} to ${r.t || "now"}`);
const move = (id, city, on) => q(`select move_customer(${id}, '${city}', '${on}')`);

test("The old address of customer 1 is still there, with an end date", async () => {
  equal(await history(1), ["Pune 2025-01-01 to 2026-06-15", "Jaipur 2026-06-15 to now"], "The history of customer 1 is wrong.");
});

test("Every sale finds exactly one city, the one of its day", async () => {
  const r = await q(`select s.id, h.city from sales s join customer_history h on h.customer_id = s.customer_id
    and s.sold_on >= h.valid_from and (h.valid_to is null or s.sold_on < h.valid_to) order by s.id, h.city`);
  equal(r.map((x) => `${x.id} ${x.city}`), ["1 Pune", "2 Jaipur", "3 Jaipur", "4 Delhi"], "The sales have the wrong cities.");
});

test("A second move makes a third row", async () => {
  await move(3, "Lucknow", "2026-02-01");
  await move(3, "Pune", "2026-09-01");
  equal(await history(3), ["Indore 2025-01-01 to 2026-02-01", "Lucknow 2026-02-01 to 2026-09-01", "Pune 2026-09-01 to now"], "The history of customer 3 is wrong.");
});

test("The same city again changes nothing", async () => {
  await move(2, "Delhi", "2026-07-01");
  equal(await history(2), ["Delhi 2025-01-01 to now"], "Customer 2 didn't move, but the history changed.");
});

test("A new customer gets a first row", async () => {
  await move(9, "Bhopal", "2026-10-01");
  equal(await history(9), ["Bhopal 2026-10-01 to now"], "Customer 9 is new.");
});

test("Each customer has exactly one open row", async () => {
  const r = await q("select customer_id from customer_history group by customer_id having count(*) filter (where valid_to is null) <> 1");
  equal(r.map((x) => x.customer_id), [], "These customers don't have exactly one address that is valid now.");
});
```

## Hint 1

You need two statements inside the function: first an `update` that closes the old row, then an `insert` that opens the new one. The city of an old row never changes.

## Hint 2

The update sets `valid_to = p_on`, but only when the open row has a **different** city. So a call with the same city closes nothing.

## Hint 3

After the update, there is no open row in two cases: the customer moved, or the customer is new. These are exactly the cases for the insert: `insert into ... select p_id, p_city, p_on where not exists (an open row of this customer)`.

## Solution

```sql
create function move_customer(p_id int, p_city text, p_on date)
returns void
language sql
as $$
  -- 1. Close the open row, but only when the city is really different
  update customer_history
  set valid_to = p_on
  where customer_id = p_id
    and valid_to is null
    and city <> p_city;

  -- 2. No open row now? The customer moved or is new, so open one
  insert into customer_history (customer_id, city, valid_from)
  select p_id, p_city, p_on
  where not exists (
    select 1 from customer_history
    where customer_id = p_id and valid_to is null
  );
$$;

select move_customer(1, 'Jaipur', '2026-06-15');

select * from customer_history order by customer_id, valid_from;
```

## Why it works

An old row is never rewritten, it only gets an end. So a report for March finds the city of March, today and in five years. The end date isn't included: a sale on the day of the move belongs to the new city only. If both dates were included, this sale would count twice.

In a data platform you write this as a `MERGE` in Delta Lake, or a tool such as dbt does it with "snapshots". SQL Server can do it alone with temporal tables. Decide it for each column: for a correction of a wrong letter in a name, replacing the value (type 1) is fine. Old personal data also needs a rule for how long you keep it.

## Try next

Add a unique index on `customer_id` with `where valid_to is null`. Now the database itself guarantees one open row for each customer, also when two moves arrive at the same time.
