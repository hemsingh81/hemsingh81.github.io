---
title: The bank file that was 380 rupees too small
kind: sql
topic: Data
level: Medium
minutes: 25
read: fin-risk-settlement, fin-payments
summary: Compare your own payments with the file from the bank, and find everything that is missing, extra or different.
---

## Story

Each morning Ashok from finance compares two lists: the payments in the shop's database and the file from the bank. Today the total of the bank is 380 rupees lower. He runs the query that Neha wrote. It shows the references P-102 and P-105. But P-105 is fine: the bank only paid it in two parts. And the differences that Ashok finds by hand are not in the result at all. One payment never arrived. One came twice. One belongs to nobody. Neha is surprised. "The query compares every payment with the bank!" It does. But only when both sides have one.

## Your task

1. Compare the **sum per `reference`** in `our_payments` with the sum per `reference` in `bank_lines`. The bank can send several lines for one payment.
2. Return only the references with a problem, with the columns `reference`, `our_amount`, `bank_amount`, `problem`.
3. `problem` is one of these texts: `missing at bank`, `missing in our books`, `different amount`.
4. The amount of a side that has nothing is NULL or 0.

## Setup

```sql
create table our_payments (
  id        int generated always as identity primary key,
  reference text not null,
  amount    int  not null
);
create table bank_lines (
  line_no   int primary key,
  reference text not null,
  amount    int  not null
);

insert into our_payments (reference, amount) values
  ('P-101', 500), ('P-102', 1200), ('P-103', 750),
  ('P-104', 300), ('P-105', 900),  ('P-106', 640);

insert into bank_lines values
  (1, 'P-101', 500),
  (2, 'P-102', 1020),                       -- two digits changed places
  (3, 'P-104', 300), (4, 'P-104', 300),     -- booked twice
  (5, 'P-105', 400), (6, 'P-105', 500),     -- one payment in two parts
  (7, 'P-106', 640),
  (8, 'P-900', 250);                        -- nobody knows this one
```

## Starter

```sql
-- Compares each payment with each bank line of the same reference.
select p.reference,
       p.amount as our_amount,
       b.amount as bank_amount,
       'different amount' as problem
from our_payments p
join bank_lines b on b.reference = p.reference
where p.amount <> b.amount
order by p.reference;
```

## Check

```js
const line = (ref) => rows.filter((r) => r.reference === ref).map((r) => `${Number(r.our_amount)} / ${Number(r.bank_amount)} ${r.problem}`);

test("A payment that never arrived is found", async () => {
  equal(line("P-103"), ["750 / 0 missing at bank"], "P-103 (ours / bank, problem).");
});

test("Money that we don't know is found", async () => {
  equal(line("P-900"), ["0 / 250 missing in our books"], "P-900 (ours / bank, problem).");
});

test("A wrong amount and a double booking are found", async () => {
  equal(line("P-102"), ["1200 / 1020 different amount"], "P-102 (ours / bank, problem).");
  equal(line("P-104"), ["300 / 600 different amount"], "P-104 (ours / bank, problem).");
});

test("Payments without a problem are not in the list", async () => {
  equal(rows.map((r) => r.reference).filter((r) => ["P-101", "P-105", "P-106"].includes(r)), [], "These references are fine, also the one that came in two parts.");
});

test("The list explains the whole difference of 380 rupees", async () => {
  const diff = rows.reduce((sum, r) => sum + Number(r.our_amount) - Number(r.bank_amount), 0);
  equal(diff, 380, "Our amounts minus the bank amounts in your list:");
});
```

## Hint 1

A normal `join` returns only references that are in **both** tables. A `left join` also keeps ours. Which join keeps the rows of both sides, also when the other side has nothing?

## Hint 2

Before you join, make one row for each reference: two small queries in `with`, each with `sum(amount)` and `group by reference`. Then join them with `full join`. For the reference, take `coalesce(o.reference, b.reference)`, or write `full join ... using (reference)`.

## Hint 3

When one side is NULL, `o.amount <> b.amount` is NULL too, and `where` removes the row. `o.amount is distinct from b.amount` treats NULL as a normal value. For the text, use `case`: first ask if the bank side is NULL, then if our side is NULL, `else 'different amount'`.

## Solution

```sql
with ours as (
  select reference, sum(amount) as amount
  from our_payments
  group by reference
),
bank as (
  select reference, sum(amount) as amount
  from bank_lines
  group by reference
)
select reference,
       ours.amount as our_amount,
       bank.amount as bank_amount,
       case
         when bank.amount is null then 'missing at bank'
         when ours.amount is null then 'missing in our books'
         else 'different amount'
       end as problem
from ours
full join bank using (reference)                   -- keeps the rows of both sides
where ours.amount is distinct from bank.amount     -- also true when one side is NULL
order by reference;
```

## Why it works

`full join` keeps everything from both lists. This is important, because the worst problems are rows without a partner. The sums per reference make split payments equal and double bookings visible. A line-by-line comparison would call both lines of P-104 correct.

Look at the last check. The list must explain the whole difference between the two totals. If it doesn't, the comparison itself has a hole. A difference of 0 isn't a proof either, because two mistakes can cancel each other out.

This work is called reconciliation. In a real system it runs every day, stores its result, and gives each open difference to a person. The bank may also book a day later, so a payment from yesterday evening can be missing only for now.

## Try next

Add a date to both tables. Show a payment as `missing at bank` only when it is older than two days.
