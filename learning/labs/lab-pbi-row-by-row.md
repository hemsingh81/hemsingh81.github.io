---
title: The market with four stalls
kind: sql
topic: Data
level: Medium
minutes: 25
read: pbi-iterators
summary: Four market stalls sell apples, and each one has its own price. Find out why the rows are right and the total is wrong, work out averages for two different lists, and give a prize to the right stall.
---

## Story

It's market day. Four stalls sell apples in sacks: the Red Tent, the Blue Tent, the Old Cart and the Yellow Umbrella. Each stall has its own price for one kilo. We count in coins.

At noon, the market woman wants to announce two things: how much money came in, and who gets a prize. She promised ten coins for *each sack* of twenty kilos or more. On her paper, there's a total of 2,310 coins. The man at the Old Cart laughs. "Then I'd be on holiday already!"

## Your task

Look first: `select * from stalls;` and `select * from sacks;`. The empty weight is a sack that nobody has put on the scale yet.

1. Create a view `money_by_stall` with `stall`, `kilos` and `money`. The money is kilos times price, worked out in each row and then added up. This is the job of `SUMX` with `RELATED`.
2. Create a view `three_totals` with *one row* and the columns `right_total`, `sums_multiplied` and `with_average`. The first one is right. The second one multiplies the sum of the kilos by the sum of the four prices. The third one takes the average of the four prices.
3. Create a view `two_averages` with one row: `for_one_sack` and `for_one_stall`. It's the average money for each sack that has a weight, and the average money for each stall. Two digits after the point.
4. Create a view `prizes` with `stall` and `coins`: ten coins for each *sack* of twenty kilos or more. All four stalls are in the list, and a stall without a heavy sack has 0.
5. Create a view `places` with `stall`, `money` and `place`. The stall with the most money has place 1.

## Setup

```sql
create table stalls (stall text primary key, price int not null);
insert into stalls values ('Red Tent', 3), ('Blue Tent', 5), ('Old Cart', 2), ('Yellow Umbrella', 4);

create table sacks (stall text not null references stalls (stall), kilos int);
insert into sacks values
  ('Red Tent', 22), ('Red Tent', 8), ('Red Tent', 10),
  ('Blue Tent', 6), ('Blue Tent', 9), ('Blue Tent', null),
  ('Old Cart', 25), ('Old Cart', 30), ('Old Cart', 20),
  ('Yellow Umbrella', 12), ('Yellow Umbrella', 12), ('Yellow Umbrella', 11);
```

## Starter

```sql
-- Work here. This prize looks at the whole stall, and not at each sack.
-- The Yellow Umbrella gets ten coins, but it has no heavy sack.
create view prizes as
select stall, case when sum(kilos) >= 20 then 10 else 0 end as coins
from sacks
group by stall;

select * from prizes order by stall;
```

## Check

```js
test("The money of each stall", async () => {
  const r = await q("select stall as s, kilos::int as k, money::int as m from money_by_stall order by 1");
  equal(r.map((x) => `${x.s}: ${x.k} kilos, ${x.m} coins`), ["Blue Tent: 15 kilos, 75 coins", "Old Cart: 75 kilos, 150 coins", "Red Tent: 40 kilos, 120 coins", "Yellow Umbrella: 35 kilos, 140 coins"], "Join the two tables, and multiply inside the sum.");
});

test("One right total and two wrong ones", async () => {
  const r = await q("select right_total::float8 as a, sums_multiplied::float8 as b, with_average::float8 as c from three_totals");
  equal(r.map((x) => `${x.a}, ${x.b}, ${x.c}`), ["485, 2310, 577.5"], "Use small queries for the prices: (select sum(price) from stalls). If you take the sum after a join, each price is counted once for every sack.");
});

test("For each sack, or for each stall", async () => {
  const r = await q("select round(for_one_sack::numeric, 2)::float8 as a, round(for_one_stall::numeric, 2)::float8 as b from two_averages");
  equal(r.map((x) => `${x.a} and ${x.b}`), ["44.09 and 121.25"], "Eleven sacks have a weight, and there are four stalls.");
});

test("The prize belongs to a sack", async () => {
  const r = await q("select stall as s, coins::int as c from prizes order by 1");
  equal(r.map((x) => `${x.s}: ${x.c}`), ["Blue Tent: 0", "Old Cart: 30", "Red Tent: 10", "Yellow Umbrella: 0"], "Test the weight of each sack first. Add up the coins after that.");
});

test("The prize follows a new sack", async () => {
  await q("insert into sacks values ('Blue Tent', 40)");
  const r = await q("select coins::int as c from prizes where stall = 'Blue Tent'");
  await q("delete from sacks where stall = 'Blue Tent' and kilos = 40");
  equal(r.map((x) => x.c), [10], "Don't write the names or the numbers of coins by hand.");
});

test("Only one stall is first", async () => {
  const r = await q("select stall as s, place::int as p from places order by 2");
  equal(r.map((x) => `${x.p}. ${x.s}`), ["1. Old Cart", "2. Yellow Umbrella", "3. Red Tent", "4. Blue Tent"], "rank() over (order by money desc) can see all four stalls.");
});
```

## Hint 1

`sum(s.kilos * t.price)` multiplies in each row, and then adds up. The join `from sacks s join stalls t on t.stall = s.stall` brings the price into the row, like `RELATED`.

## Hint 2

For `for_one_sack`, take `avg(s.kilos * t.price)`. A sack without a weight has no result, and `avg` leaves it out. For `for_one_stall`, go through another list: `avg(money)` from your view `money_by_stall`.

## Hint 3

For the prize, the test must stand *inside* the sum: `sum(case when kilos >= 20 then 10 else 0 end)`. If you've made a view already, drop it first: `drop view if exists prizes;`.

## Solution

```sql
drop view if exists prizes;

create view money_by_stall as
select t.stall, sum(s.kilos) as kilos, sum(s.kilos * t.price) as money
from sacks s
join stalls t on t.stall = s.stall
group by t.stall;

create view three_totals as
select (select sum(money) from money_by_stall) as right_total,
       (select sum(kilos) from sacks) * (select sum(price) from stalls) as sums_multiplied,
       (select sum(kilos) from sacks) * (select avg(price) from stalls) as with_average;

create view two_averages as
select (select round(avg(s.kilos * t.price), 2)
        from sacks s join stalls t on t.stall = s.stall) as for_one_sack,
       (select round(avg(money), 2) from money_by_stall) as for_one_stall;

create view prizes as
select stall, sum(case when kilos >= 20 then 10 else 0 end) as coins
from sacks
group by stall;

create view places as
select stall, money, rank() over (order by money desc) as place
from money_by_stall;

select * from places order by place;
```

## Why it works

All the apples together bring 485 coins. On the paper, there were 2,310. That's 165 kilos times 14 coins, and 14 is the sum of the four prices. Nobody pays 14 coins for a kilo. With the average price, it's 577.5. That's wrong, too, but nobody would laugh about it. The cheapest stall has sold the most kilos, so the normal average is too high here.

The prize is the more interesting mistake. The Yellow Umbrella has 35 kilos, but no sack with twenty. If you add up the kilos first, you can't see the sacks any more. The market woman said "for each sack". So the test belongs to the sack, and the adding up comes at the end.

There's one more small trap in the data. The Yellow Umbrella has two sacks with exactly 12 kilos. In SQL, they're simply two rows. In DAX, a measure inside `SUMX(sacks, …)` would turn each row into a filter, and the filter would fit *both* sacks. Each of them would count 24 kilos. That's why a table needs something that makes each row different.

## Try next

Change the rule: ten coins for each *stall* with more than 30 kilos. Which stalls get a prize now? The rule now talks about stalls, so you go through another list. Then give each sack a number, and find the heaviest sack of each stall.
