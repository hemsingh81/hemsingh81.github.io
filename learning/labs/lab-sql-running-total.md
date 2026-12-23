---
title: The balance after every payment
kind: sql
topic: Data
level: Medium
minutes: 20
read: de-interview-tier2, sa-m17
summary: Calculate a running balance for each account, also when two payments have the same date.
---

## Story

Ashok from finance checks the wallet of the shop app. The statement of each account shows every payment and the balance after it. On most lines it is correct. But when an account has two payments on one day, both lines show the same balance, as if the second payment had already happened. The balance also continues from one account into the next. Customers call and ask where their money is. No money is lost, but trust is. Rahul finds that the query uses a window function, and that two small parts of it are missing. He asks you to repair it.

## Your task

1. For each line, `balance` must be the sum of all payments of the **same account** up to and including this line.
2. The order inside an account is `booked_on`, then `id`.
3. Two payments on one day must have two different balances, one after the other.
4. Keep the columns `account`, `id`, `booked_on`, `amount`, `balance`, and keep all lines.

## Setup

```sql
create table payments (
  id        int primary key,
  account   text not null,
  booked_on date not null,
  amount    int  not null     -- in rupees, negative when money goes out
);

insert into payments values
  (1, 'A-100', '2026-05-01', 1000),
  (2, 'B-200', '2026-05-01',  500),
  (3, 'A-100', '2026-05-03', -200),
  (4, 'A-100', '2026-05-03', -300),
  (5, 'B-200', '2026-05-04',  250),
  (6, 'A-100', '2026-05-09',  700),
  (8, 'B-200', '2026-05-06',  100),
  (7, 'B-200', '2026-05-06', -400);
```

## Starter

```sql
select account, id, booked_on, amount,
       sum(amount) over (
         order by booked_on      -- something is missing here
       ) as balance
from payments
order by account, booked_on, id;
```

## Check

```js
const bal = (id) => { const r = rows.find((x) => Number(x.id) === id); return r ? Number(r.balance) : null; };

test("All eight payments are still there", async () => {
  equal(rows.map((r) => Number(r.id)).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8], "The ids in your result are wrong.");
});

test("Each account begins with its own first payment", async () => {
  equal([bal(1), bal(2)], [1000, 500], "The first balances of A-100 and B-200 are wrong.");
});

test("Two payments on one day have their own balance", async () => {
  equal([bal(3), bal(4)], [800, 500], "The balances after payments 3 and 4 are wrong.");
});

test("On the same day, the lower id comes first", async () => {
  equal([bal(7), bal(8)], [350, 450], "The balances after payments 7 and 8 are wrong.");
});

test("The last balance is the sum of the account", async () => {
  equal([bal(6), bal(8)], [1200, 450], "The final balances of A-100 and B-200 are wrong.");
});
```

## Hint 1

There are two different faults. First ask: where should the sum begin again at zero? Then ask: which of two payments on the same day is first?

## Hint 2

`partition by` inside the brackets starts the sum again for each account. For the second fault, the sorting inside `over` must be clear for every line.

## Hint 3

With only `booked_on`, two payments on one day are equal for PostgreSQL, and it adds both at the same time. Add `id` to the `order by`, so that no two lines are equal.

## Solution

```sql
select account, id, booked_on, amount,
       sum(amount) over (
         partition by account          -- each account starts at zero
         order by booked_on, id        -- no two lines are equal
         rows unbounded preceding      -- from the first line up to this one
       ) as balance
from payments
order by account, booked_on, id;
```

## Why it works

When a window has an `order by`, the normal rule is: add everything up to the current row **and all rows that are equal to it**. Two payments on one day are equal, so both get the total of the day. With `id` in the sorting, no rows are equal any more. The words `rows unbounded preceding` say it directly: go row by row. It is good to write them, because the next reader sees what you mean.

The same pattern gives stock levels, running costs of a cloud budget, or messages waiting in a queue. The database reads the sorted rows once. Without a window function, people write a subquery for each line, and this becomes very slow in a long list.

## Try next

Add a second column with `avg(amount) over (partition by account order by booked_on, id rows between 2 preceding and current row)`. Watch the first two lines of each account: the average uses fewer than three payments there.
