---
title: Do our new customers come back?
kind: sql
topic: Data
level: Hard
minutes: 30
read: de-elt-medallion, db-interview-tier3
summary: Follow the customers of each start month and count how many of them bought again one and two months later.
---

## Story

Anita, the head of sales, is happy. January had 4 buyers, February had 6, March had 6. "People love us and come back." Divya, the product manager, isn't so sure. In February the company paid for a lot of advertising. Maybe the old customers leave and only new ones replace them. The monthly number can't show this. Nisha wants to put the customers into groups. Everybody who bought for the first time in January is one group, a cohort. Then she can ask: how many of exactly these people bought again in February, and how many in March?

## Your task

The report is made on 1 April 2026, so March is the last complete month. Only orders with the status `paid` count.

1. The start month of a customer is the month of the **first paid order**.
2. Return one row for each start month, the oldest first: `start_month` (a text such as `2026-01`), `customers`, `after_1`, `after_2`.
3. `after_1` is the number of these customers who bought exactly one month after their start month, `after_2` exactly two months after. Count each customer once.
4. Show 0 when nobody came back, but NULL when the month isn't over yet. For the start month March, both are NULL.

## Setup

```sql
create table orders (
  id          int generated always as identity primary key,
  customer_id int  not null,
  placed_on   date not null,
  status      text not null check (status in ('paid', 'cancelled'))
);

insert into orders (customer_id, placed_on, status) values
  -- start in December
  (1, '2025-12-03', 'paid'), (1, '2026-01-10', 'paid'), (1, '2026-02-05', 'paid'),
  (2, '2025-12-20', 'paid'), (2, '2026-03-02', 'paid'),
  (3, '2025-12-28', 'paid'),
  -- start in January
  (4, '2026-01-05', 'paid'), (4, '2026-02-01', 'paid'), (4, '2026-02-20', 'paid'), (4, '2026-02-25', 'paid'),
  (5, '2026-01-31', 'paid'), (5, '2026-03-01', 'paid'),
  (6, '2026-01-15', 'paid'), (6, '2026-02-10', 'cancelled'),
  -- start in February
  (7, '2026-01-20', 'cancelled'), (7, '2026-02-11', 'paid'),
  (8,  '2026-02-14', 'paid'), (9,  '2026-02-15', 'paid'), (10, '2026-02-27', 'paid'),
  -- start in March
  (11, '2026-03-03', 'paid'), (12, '2026-03-04', 'paid'), (12, '2026-03-20', 'paid'),
  (13, '2026-03-09', 'paid'), (14, '2026-03-30', 'paid');
```

## Starter

```sql
-- Counts the buyers of each month. But are they the same people?
with buyers as (
  select date_trunc('month', placed_on)::date as month,
         count(distinct customer_id) as n
  from orders
  where status = 'paid'
  group by 1
)
select to_char(month, 'YYYY-MM')          as start_month,
       n                                  as customers,
       lead(n, 1) over (order by month)   as after_1,
       lead(n, 2) over (order by month)   as after_2
from buyers
order by month;
```

## Check

```js
const line = (month) => rows.filter((r) => r.start_month === month)
  .map((r) => ["customers", "after_1", "after_2"].map((c) => (r[c] == null ? null : Number(r[c]))));

test("Each start month has one row, the oldest first", async () => {
  equal(rows.map((r) => r.start_month), ["2025-12", "2026-01", "2026-02", "2026-03"], "The start months are wrong.");
});

test("Each customer belongs to the month of the first paid order", async () => {
  equal(rows.map((r) => Number(r.customers)), [3, 3, 4, 4], "The number of customers for each start month is wrong.");
});

test("January: several orders count once, and a cancelled one doesn't count", async () => {
  equal(line("2026-01"), [[3, 1, 1]], "January: customers, after_1, after_2.");
});

test("December: counting goes on over the new year", async () => {
  equal(line("2025-12"), [[3, 1, 1]], "December: customers, after_1, after_2.");
});

test("Nobody came back is 0, not known yet is NULL", async () => {
  equal(line("2026-02"), [[4, 0, null]], "February: March is over, April isn't. customers, after_1, after_2.");
  equal(line("2026-03"), [[4, null, null]], "March: customers, after_1, after_2.");
});
```

## Hint 1

First find the start month of each customer: `min(placed_on)` over the paid orders, grouped by `customer_id`, then `date_trunc('month', ...)`. This table has one row for each customer.

## Hint 2

Join the paid orders back to it. For each order you now know the start month and the order month. An order is "one month after" when its month is equal to `start_month + interval '1 month'`. With this comparison, the new year is no problem.

## Hint 3

Count with `count(distinct customer_id) filter (where order_month = start_month + interval '1 month')`. For the NULL, put a `case` around it: `case when start_month + interval '1 month' <= date '2026-03-01' then ... end`. A `case` without `else` gives NULL.

## Solution

```sql
with paid as (
  select customer_id, date_trunc('month', placed_on)::date as order_month
  from orders
  where status = 'paid'
),
starts as (                      -- one row for each customer
  select customer_id, min(order_month) as start_month
  from paid
  group by customer_id
)
select to_char(s.start_month, 'YYYY-MM') as start_month,
       count(distinct s.customer_id) as customers,
       -- a "case" without "else" gives NULL: this month isn't over yet
       case when s.start_month + interval '1 month' <= date '2026-03-01' then
         count(distinct s.customer_id) filter (where p.order_month = s.start_month + interval '1 month')
       end as after_1,
       case when s.start_month + interval '2 months' <= date '2026-03-01' then
         count(distinct s.customer_id) filter (where p.order_month = s.start_month + interval '2 months')
       end as after_2
from starts s
join paid p on p.customer_id = s.customer_id
group by s.start_month
order by s.start_month;
```

## Why it works

The number of buyers per month mixes old and new people. A cohort is a fixed group: nobody can join it later. So the numbers in one row speak about the same people, and you see if they stay.

In this data, four people started in February, and none of them came back in March. The advertising brought buyers, but no regular customers. The total of 6 in March hid this.

The difference between 0 and NULL is important. A 0 for a month that isn't over looks like a disaster, and an average over it is wrong too. Say also what "come back" means. Here it is an order in exactly this month. Other teams count "in this month or later". Both are fine, but don't mix them.

## Try next

Show percentages instead of numbers. Then change the rule to "one month later or any time after it", and compare December.
