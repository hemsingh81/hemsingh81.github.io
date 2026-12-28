---
title: One sheet for the swimming pool
kind: sql
topic: Data
level: Medium
minutes: 40
read: sql-star
summary: Geeta sells tickets at an open-air pool, and the town wants to see the whole summer on one sheet. Build a small star with a calendar, give each ticket the price of its own day, show the month in which the pool was empty, and put the costs beside it.
---

## Story

Geeta sells the tickets at the open-air pool. The summer is over, and the town asks: "How did it go, month by month? And what's left after the costs?" Geeta has a list of all tickets. But two things make it difficult. The adult ticket got a new price in the middle of the summer. And in June, the pump was broken. "There was no water in the pool," she says. "So there's nothing in my list. But the costs were there!"

## Your task

Look first: `select * from sales order by id;`, `select * from ticket_prices;` and `select * from costs;`.

1. Fill `dim_date` with one row for each day from `2026-05-01` to `2026-08-31`: the `day`, the number of the `month`, and `is_weekend` (Saturday and Sunday).
2. Fill `fact_visits`: one row for each sale, with the price of its own day in `amount`. In `ticket_prices`, the first day is included, and the end isn't.
3. Create a view `by_month` with the columns `month`, `tickets` and `total`. June must be there too, with 0 and 0.
4. Create a view `left_over` with the columns `month`, `total`, `cost` and `left_over`. The table `costs` has one row for each month.
5. Loading the same sale twice must be refused, and so must a sale on a day that isn't in the calendar.

## Setup

```sql
create table tickets (id int primary key, name text not null);
insert into tickets values (1, 'Adult'), (2, 'Child'), (3, 'Family');

create table ticket_prices (
  ticket_id  int  not null,
  price      int  not null,
  valid_from date not null,
  valid_to   date
);
insert into ticket_prices values
  (1, 100, '2026-01-01', '2026-07-01'),
  (1, 120, '2026-07-01', null),
  (2,  50, '2026-01-01', null),
  (3, 250, '2026-01-01', null);

create table sales (id int primary key, day date not null, ticket_id int not null);
insert into sales values
  (1, '2026-05-02', 1), (2, '2026-05-02', 2), (3, '2026-05-09', 3),
  (4, '2026-05-16', 1), (5, '2026-05-20', 2), (6, '2026-05-31', 1),
  (7, '2026-07-01', 1), (8, '2026-07-04', 3), (9, '2026-07-11', 2),
  (10, '2026-07-18', 1), (11, '2026-07-21', 1), (12, '2026-07-25', 2),
  (13, '2026-08-01', 3), (14, '2026-08-02', 1), (15, '2026-08-08', 1),
  (16, '2026-08-12', 2), (17, '2026-08-22', 3), (18, '2026-08-30', 1);

create table costs (month int primary key, cost int not null);
insert into costs values (5, 300), (6, 300), (7, 400), (8, 400);
```

## Starter

```sql
-- Work here
create table dim_date (
  day        date    not null,
  month      int     not null,
  is_weekend boolean not null
);

create table fact_visits (
  sale_id   int  not null,
  day       date not null,
  ticket_id int  not null,
  amount    int  not null
);

-- A first try: is that really what came in?
select count(*) as tickets, sum(p.price) as total
from sales s
join ticket_prices p on p.ticket_id = s.ticket_id;
```

## Check

```js
test("The calendar has every day of the four months, once", async () => {
  const r = await q("select count(*)::int as n, count(distinct day)::int as d, min(day)::text as a, max(day)::text as b from dim_date");
  equal([r[0].n, r[0].d, r[0].a, r[0].b], [123, 123, "2026-05-01", "2026-08-31"], "May, June, July and August have 31 + 30 + 31 + 31 days.");
});

test("The calendar knows the month and the weekend", async () => {
  const r = await q("select month::int as m, count(*)::int as n, count(*) filter (where is_weekend)::int as w from dim_date group by month order by month");
  equal(r.map((x) => `${x.m}: ${x.n} days, ${x.w} at the weekend`), ["5: 31 days, 10 at the weekend", "6: 30 days, 8 at the weekend", "7: 31 days, 8 at the weekend", "8: 31 days, 10 at the weekend"], "ISODOW gives 6 for Saturday and 7 for Sunday.");
});

test("Each sale is in the fact table exactly once", async () => {
  const r = await q("select sale_id::int as id from fact_visits order by sale_id");
  equal(r.map((x) => x.id), Array.from({ length: 18 }, (_, i) => i + 1), "A sale is there twice? Then it met two prices. A sale is missing? Then it met none.");
});

test("Each sale has the price of its own day", async () => {
  const r = await q("select sale_id::int as id, amount::int as a from fact_visits where sale_id in (1, 6, 7, 11, 12, 17) order by sale_id, amount");
  equal(r.map((x) => `${x.id}: ${x.a}`), ["1: 100", "6: 100", "7: 120", "11: 120", "12: 50", "17: 250"], "Sale 7 was on 1 July, the first day of the new price.");
});

test("The sheet shows four months, and June is a real zero", async () => {
  const r = await q("select month::int as m, tickets::int as n, total::int as t from by_month order by month");
  equal(r.map((x) => `${x.m}: ${x.n} tickets, ${x.t}`), ["5: 6 tickets, 650", "6: 0 tickets, 0", "7: 6 tickets, 710", "8: 6 tickets, 910"], "June is missing? Begin with the calendar. June has 30 tickets? Then you count days, and not sales. June is empty? Use COALESCE.");
});

test("The costs are counted once for each month", async () => {
  const r = await q("select month::int as m, total::int as t, cost::int as c, left_over::int as l from left_over order by month");
  equal(r.map((x) => `${x.m}: ${x.t} - ${x.c} = ${x.l}`), ["5: 650 - 300 = 350", "6: 0 - 300 = -300", "7: 710 - 400 = 310", "8: 910 - 400 = 510"], "Are the costs far too high? Then they stand beside each ticket. Add up the tickets first, then join.");
});

test("The star protects itself", async () => {
  ok(await fails("insert into fact_visits (sale_id, day, ticket_id, amount) values (1, '2026-05-02', 1, 100)"), "Sale 1 is in there twice now. Which column names one row?");
  ok(await fails("insert into fact_visits (sale_id, day, ticket_id, amount) values (99, '2027-01-01', 1, 100)"), "This day isn't in the calendar. The fact table should point to dim_date.");
});
```

## Hint 1

`generate_series(timestamp '2026-05-01', timestamp '2026-08-31', interval '1 day') as d` gives one row for each day. Then `d::date` is the day, `extract(month from d)` is the month, and `extract(isodow from d) in (6, 7)` is true at the weekend. Give `dim_date` a primary key on `day`, so that the fact table can point to it.

## Hint 2

For `fact_visits`, join the sales with the prices. The `on` needs three conditions: the same ticket, `valid_from <= day`, and `(valid_to > day or valid_to is null)`. Then count: 18 sales must stay 18 rows.

## Hint 3

For `by_month`, begin with `dim_date` and add the facts with a `left join`. Count `sale_id`, and not `*`, because `count(*)` also counts the empty days. For `left_over`, use `by_month`. It already has one row for each month, so the costs fit exactly.

## Solution

```sql
create table dim_date (
  day        date    primary key,
  month      int     not null,
  is_weekend boolean not null
);

insert into dim_date
select d::date,
       extract(month from d),
       extract(isodow from d) in (6, 7)
from generate_series(timestamp '2026-05-01',
                     timestamp '2026-08-31',
                     interval '1 day') as d;

create table fact_visits (
  sale_id   int  primary key,
  day       date not null references dim_date (day),
  ticket_id int  not null references tickets (id),
  amount    int  not null
);

-- the difficult rule, used once
insert into fact_visits (sale_id, day, ticket_id, amount)
select s.id, s.day, s.ticket_id, p.price
from sales s
join ticket_prices p on p.ticket_id = s.ticket_id
                    and p.valid_from <= s.day
                    and (p.valid_to > s.day or p.valid_to is null);

-- begin with the calendar, so June is there
create view by_month as
select d.month,
       count(f.sale_id)           as tickets,
       coalesce(sum(f.amount), 0) as total
from dim_date d
left join fact_visits f on f.day = d.day
group by d.month;

-- one row for each month on both sides
create view left_over as
select m.month, m.total, c.cost, m.total - c.cost as left_over
from by_month m
join costs c on c.month = m.month;

select * from left_over order by month;
```

## Why it works

The first try gave 27 tickets, but only 18 were sold. Each adult ticket had met both prices. In your star, the right price is looked up once, when you load. After that, nobody has to think about it again.

June has no sale, so no query on the sales can show it. The calendar can. It has 30 days in June, and all of them are empty. That's a real zero, and the town can see it.

And the costs are for a month, while a ticket is for a day. If you join them directly, May has its costs six times. So `by_month` makes one row for each month first. Then one row meets one row.

## Try next

The town asks: "How many tickets were sold at the weekend, and how many on the other days?" You need only one new query, and no new table. Which word from the calendar do you group by?
