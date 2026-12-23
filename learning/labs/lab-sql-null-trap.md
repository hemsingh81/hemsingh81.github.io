---
title: The list that was suddenly empty
kind: sql
topic: Data
level: Easy
minutes: 20
read: atl-c16, db-cloud-migrations
summary: Find out why NOT IN returns no rows when one value is NULL, and write the query in a safe way.
---

## Story

Divya, the product manager, sends a friendly email to all customers who have never ordered. The list comes from a view. It worked well for a year. On Tuesday the list was empty. No error, no warning, only zero rows. The sales team thought that every customer had finally bought something. The truth was different: on Monday the shop had started to accept orders from guests without an account. These orders have no customer number, so `customer_id` is `NULL`. One such order was enough to make the complete list empty. Rahul shows the team why this happens.

## Your task

1. Run the starter and look at the empty result.
2. Rewrite the view `never_ordered`, so that it returns `id` and `name` of all customers without an order.
3. Orders of guests are correct data. Don't delete or change them, and the view must work with any number of them.

## Setup

```sql
create table customers (
  id   int primary key,
  name text not null
);

create table orders (
  id          int primary key,
  customer_id int references customers (id),   -- null for a guest
  total       int not null
);

insert into customers values
  (1, 'Asha'), (2, 'Babu'), (3, 'Geeta'), (4, 'Raju'), (5, 'Usha');

insert into orders values
  (101, 1, 500),
  (102, 3, 250),
  (103, 1, 900),
  (104, null, 120);     -- the first guest
```

## Starter

```sql
create view never_ordered as
select c.id, c.name
from customers c
where c.id not in (select o.customer_id from orders o);

select * from never_ordered order by id;
```

## Check

```js
const names = async () => (await q("select name from never_ordered order by name")).map((r) => r.name);

test("The customers without an order are in the list", async () => {
  equal(await names(), ["Babu", "Raju", "Usha"], "The names in never_ordered are wrong.");
});

test("The order of the guest is still in the table", async () => {
  const r = await q("select customer_id, total from orders where id = 104");
  equal(r, [{ customer_id: null, total: 120 }], "Order 104 has changed.");
});

test("More guests don't change the list", async () => {
  const before = await names();
  await q("insert into orders values (201, null, 70), (202, null, 80)");
  const after = await names();
  ok(after.length > 0, "The list is empty.");
  equal(after, before, "Two new guest orders changed the list.");
});

test("A customer leaves the list after the first order", async () => {
  await q("insert into orders values (203, 2, 60)");
  const n = await names();
  ok(n.length > 0 && !n.includes("Babu"), "Babu has an order now, or your list is empty.");
});

test("A new customer comes into the list", async () => {
  await q("insert into customers values (6, 'Lata')");
  ok((await names()).includes("Lata"), "Lata has no order, but she isn't in the list.");
});
```

## Hint 1

`NULL` means "not known". Is 2 different from a value that isn't known? PostgreSQL answers "not known", and `where` keeps only rows with a clear "true".

## Hint 2

Don't compare with a list of values. Ask a question for each customer: does an order of this customer exist? SQL has a word for this question.

## Hint 3

Use `where not exists (select 1 from orders o where ...)`. Inside the brackets, connect the order with the customer of the outer query. A guest order never matches, so it does no harm.

## Solution

```sql
create view never_ordered as
select c.id, c.name
from customers c
where not exists (
  select 1
  from orders o
  where o.customer_id = c.id     -- a NULL never matches, so it does no harm
);

select * from never_ordered order by id;
```

## Why it works

`id not in (1, 3, null)` means `id <> 1 and id <> 3 and id <> null`. The last part is never true, only "not known". So the complete condition is never true, and no row comes back. `not exists` only asks if a matching row is there. The answer is always yes or no.

`not exists` is usually also quicker, because PostgreSQL can plan it as an "anti join". Make it a habit: use `not exists` for "has no ...". In C#, `null != 2` is true, so the rules aren't the same. EF Core adds extra conditions to hide this difference, but raw SQL and reports don't have this help. And think about it before you make a column nullable: which queries use it?

## Try next

Go back to `not in` and add `where o.customer_id is not null` inside the brackets. It works too. Then think: who will remember this line in the next query?
