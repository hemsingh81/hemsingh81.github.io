---
title: Ch 3 · Groups and sums
track: SQL and Data Modelling from Zero
date: 2026-12-28
summary: Learn to turn many rows into a few numbers with COUNT, SUM, AVG, GROUP BY and HAVING. See how a sum can be far too high without any error. Told in a tailor's shop that may close before the evening. Every query on the page ran on a real PostgreSQL.
---

The landlord of the smallest shop wants an answer by six o'clock: stay, or go. The owner asks for one number for each shop. She gets three numbers in ten minutes, and all three are wrong. After this page, you can add up, count and compare groups of rows. And you know how to prove a sum before somebody decides with it.

## Learning objectives

After reading this page, you'll be able to:

- Turn many rows into one number with `COUNT`, `SUM`, `AVG`, `MIN` and `MAX`.
- Get one line for each shop, each customer or each garment with `GROUP BY`.
- Choose between `WHERE` and `HAVING`.
- Explain what `COUNT` and `AVG` do with empty fields.
- Notice when a join makes a sum too high, and repair it.

## In short

A **group** is a pile of rows that have something in common. You make one line out of each pile:

1. `FROM orders`: take all orders.
2. `GROUP BY shop`: make one pile for each shop.
3. `COUNT(*)`: how many rows are in the pile?
4. `SUM(price)`: what do their prices add up to?

Two filters work at two different times:

- `WHERE` looks at single rows, **before** the piles are made.
- `HAVING` looks at whole piles, **after** the counting.

A wrong sum gives no error. The most common reason is a join that puts the same row into a pile twice. So first add up, then join.

You need [Ch 2 · Join two tables](#sql-joins) for this page: `JOIN`, `LEFT JOIN`, and why a join can double rows.

## Words you need

| Word | Simple meaning |
|---|---|
| Group | A pile of rows with the same value, such as the same shop |
| Aggregate function | A function that makes one value out of many rows, such as `SUM` |
| `COUNT` | How many? |
| `SUM` | Everything added up |
| `AVG` | The average: the sum divided by the number of values |
| `GROUP BY` | Says which rows go into the same pile |
| `HAVING` | A filter for piles |
| Subtotal | The sum of one part |
| Grand total | The sum of everything |
| `WITH` | Gives the result of one query a name, so that the next query can use it |

## Tuesday, 10:00: one shop has to go

It's the day after the rain. The phone rings in Old Market, and Sunita answers.

> **Sunita:** "The landlord wants the rooms at Station for somebody else. I can keep them for one more year. But I must say yes or no by six."

Station is the smallest of the three shops. Pankaj has been running it for eleven years. He knows every customer who comes from the train.

> **Sunita:** "Neha, I need one number for each shop. What do they bring in?"

Ten minutes later, Neha sends a list:

| shop | total |
|---|---|
| Lake Road | 30050 |
| Old Market | 15600 |
| Station | 3150 |

Sunita looks at it for a long time. Then she looks for the landlord's number.

> **Nisha:** "Wait. Has anybody checked this sum by hand?"

Nobody has. And all three numbers are wrong. This page is the way to the right ones. At the end, you'll also see where the wrong ones came from.

## From twelve rows to one number

These are the 12 orders again. Today we leave out the columns that we don't need. But there's a new one: `hours`. When a garment is finished, the tailor writes down how many hours it took.

| id | customer_id | shop | garment | price | hours |
|---|---|---|---|---|---|
| 101 | 1 | Old Market | Suit | 4200 | 20 |
| 102 | 2 | Lake Road | Blouse | 650 | 3 |
| 103 | 3 | Station | Kurta | 900 | 4 |
| 104 | 4 | Lake Road | Lehenga | 7800 | 60 |
| 105 | 5 | Old Market | Suit | 4200 | 20 |
| 106 | 6 | Station | Blouse | 650 | 2 |
| 107 | 7 | Old Market | Kurta | 900 | (empty) |
| 108 | 8 | Lake Road | Lehenga | 6900 | 50 |
| 109 | 9 | Station | Shirt | 800 | 3 |
| 110 | 4 | Old Market | Blouse | 650 | 3 |
| 111 | 10 | Old Market | Shirt | 800 | (empty) |
| 112 | 2 | Old Market | Kurta | 900 | 5 |

Orders 107 and 111 aren't finished, so their hours are empty.

Until now, each row of a table gave one row of the answer. An **aggregate function** is different. It takes many rows and gives back one value:

```sql
SELECT COUNT(*)   AS orders,
       SUM(price) AS total,
       MIN(price) AS cheapest,
       MAX(price) AS dearest
FROM orders;
```

| orders | total | cheapest | dearest |
|---|---|---|---|
| 12 | 29350 | 650 | 7800 |

Twelve rows went in, and one came out. That one number, 29,350, already helps. Add up Neha's three shops: 30,050 and 15,600 and 3,150 make 48,800. So her list has far more money than all orders together.

> **Rule:** Before you split a number into parts, get the grand total. The parts must add up to it.

## GROUP BY: one line for each shop

Now Neha begins again. She wants one line for each shop:

```sql
SELECT shop,
       COUNT(*)   AS orders,
       SUM(price) AS total
FROM orders
GROUP BY shop
ORDER BY total DESC;
```

| shop | orders | total |
|---|---|---|
| Lake Road | 3 | 15350 |
| Old Market | 6 | 11650 |
| Station | 3 | 2350 |

This drawing shows what `GROUP BY` does with the rows:

```mermaid
flowchart LR
  A["12 orders"] --> B{"Which shop?"}
  B --> C["Lake Road: 3 orders"]
  B --> D["Old Market: 6 orders"]
  B --> E["Station: 3 orders"]
  C --> F["One line each"]
  D --> F
  E --> F
```

- The database makes one pile for each different value of `shop`.
- `COUNT` and `SUM` then work inside each pile, not on the whole table.
- 15,350 and 11,650 and 2,350 make 29,350. The parts fit the grand total.

Think of coins in a jar. You make a pile for each sort of coin, and then you count each pile. Nobody counts the whole jar and hopes to know how many of each there are.

> **Sunita:** "So Lake Road doesn't bring in 30,000. But Station is still the smallest."
>
> **Nisha:** "The smallest sum, yes. Don't call the landlord yet."

## The column that has no single value

Neha wants to see the garments, too. She simply adds the column:

```sql
SELECT shop, garment, SUM(price) AS total
FROM orders
GROUP BY shop;
```

The database refuses: `column "orders.garment" must appear in the GROUP BY clause or be used in an aggregate function`.

It's a long sentence, but it's right. The line for Station stands for three orders: a kurta, a blouse and a shirt. Which garment should stand in that one field? There's no single answer.

For each column in `SELECT`, there are only two ways:

- It's in `GROUP BY`. Then it has the same value in the whole pile.
- It's inside an aggregate function. Then the function makes one value out of many.

`shop` is in `GROUP BY`. `price` is inside `SUM`. `garment` is neither, so the database can't show it.

> **Rule:** Ask for each column: "Is there exactly one value for the whole pile?" If not, group by it or aggregate it.

What should Neha do? If she wants a line for each garment, she groups by two columns.

## Two columns in GROUP BY

You can group by more than one column. Then each **combination** gets a pile:

```sql
SELECT shop, garment,
       COUNT(*)   AS orders,
       SUM(price) AS total
FROM orders
GROUP BY shop, garment
ORDER BY shop, garment;
```

| shop | garment | orders | total |
|---|---|---|---|
| Lake Road | Blouse | 1 | 650 |
| Lake Road | Lehenga | 2 | 14700 |
| Old Market | Blouse | 1 | 650 |
| Old Market | Kurta | 2 | 1800 |
| Old Market | Shirt | 1 | 800 |
| Old Market | Suit | 2 | 8400 |
| Station | Blouse | 1 | 650 |
| Station | Kurta | 1 | 900 |
| Station | Shirt | 1 | 800 |

Now you see something new. Almost all the money of Lake Road comes from two wedding dresses. And Station makes only small things: nothing costs more than 900.

- More columns in `GROUP BY` give more and smaller piles.
- Combinations that don't exist don't get a line. There's no line for a suit at Station, not even with a zero.

> **Which columns should you choose?** Say the question aloud and listen for the words "for each". "The total **for each** shop and **for each** garment" needs exactly these two.

## What does COUNT really count?

Sunita asks a simple question: "How many garments are finished?" There are three ways to count, and they give three different answers:

```sql
SELECT COUNT(*)                    AS orders,
       COUNT(hours)                AS finished,
       COUNT(DISTINCT customer_id) AS customers
FROM orders;
```

| orders | finished | customers |
|---|---|---|
| 12 | 10 | 10 |

- `COUNT(*)` counts rows. It doesn't look inside.
- `COUNT(hours)` counts only the rows where `hours` isn't empty. Two garments aren't finished, so it's 10.
- `COUNT(DISTINCT customer_id)` counts each different customer once. Lata and Geeta have two orders each, so 12 orders come from 10 people.

The last one has a surprise. Count the customers for each shop, and you get 3, 6 and 3. That makes 12, not 10. Lata and Geeta were in two shops, so each of them is counted twice.

> **Watch out!** You can add up sums. You can't add up numbers of **different** people. For the total, ask the database again without the groups.

## The average that fits nobody

Kavya reads over Neha's shoulder. She sees the average price of all orders:

```sql
SELECT ROUND(AVG(price)) AS average
FROM orders;
```

It says 2446.

> **Kavya:** "Which garment costs 2,446?"
>
> **Neha:** "None. The small things cost less than 1,000, and the big ones more than 4,000."

An average is only one point in the middle. Sometimes there's nothing at that point. So show the smallest and the largest value beside it:

```sql
SELECT shop,
       ROUND(AVG(price)) AS average,
       MIN(price)        AS cheapest,
       MAX(price)        AS dearest
FROM orders
GROUP BY shop
ORDER BY shop;
```

| shop | average | cheapest | dearest |
|---|---|---|---|
| Lake Road | 5117 | 650 | 7800 |
| Old Market | 1942 | 650 | 4200 |
| Station | 783 | 650 | 900 |

At Station, the average tells the truth: everything costs about the same. At Lake Road, it hides a blouse for 650.

There are two more traps:

- **`AVG` leaves out empty fields.** The average of `hours` is 17.0, because it divides by the 10 finished garments, not by 12.
- **Don't take the average of averages.** The three averages above give 2,614, not 2,446. Station with three orders would count as much as Old Market with six.

When a few very large values pull the average up, the **median** helps: the value in the middle of the sorted row. There's a lab about it: [26 hours became 2](#labs/lab-sql-median).

## What does one hour bring?

It's eleven o'clock. Pankaj calls from Station. He has heard the news.

> **Pankaj:** "Of course my sum is small. I don't make wedding dresses. But my people never sit around!"

He has a point. A lehenga brings 7,800, but it takes 60 hours. A blouse at Station brings 650 in 2 hours. So what does each shop bring in **for each hour of work**?

```sql
SELECT shop,
       SUM(price) AS total,
       SUM(hours) AS hours,
       ROUND(1.0 * SUM(price) / SUM(hours)) AS per_hour
FROM orders
WHERE hours IS NOT NULL
GROUP BY shop
ORDER BY per_hour DESC;
```

| shop | total | hours | per_hour |
|---|---|---|---|
| Station | 2350 | 9 | 261 |
| Old Market | 9950 | 48 | 207 |
| Lake Road | 15350 | 113 | 136 |

The list has turned around. The smallest shop brings in the most for each hour. Two details in this query matter:

- **`WHERE hours IS NOT NULL`.** Without it, Old Market gets the money of two garments that aren't finished, but not their hours. Then its number is too high: 243 and not 207. Both parts of a division must come from the same rows.
- **`1.0 *`.** Both sums are whole numbers. If you divide two whole numbers, the database cuts off the rest: 7 divided by 2 is 3. With `1.0`, it calculates exactly.

> **Is that the profit?** No. Cloth and rent aren't in it, and 12 orders are far too few for a real decision. The table is so small only because you should be able to check each number by hand.

## WHERE or HAVING: before or after the piles

Sunita wants to see only the shops that bring in more than 5,000. Neha writes what she knows:

```sql
SELECT shop, SUM(price) AS total
FROM orders
WHERE SUM(price) > 5000
GROUP BY shop;
```

The answer: `aggregate functions are not allowed in WHERE`. This drawing shows why:

```mermaid
flowchart LR
  A["FROM: take the rows"] --> B["WHERE: keep single rows"]
  B --> C["GROUP BY: make the piles"]
  C --> D["HAVING: keep whole piles"]
  D --> E["SELECT: build the columns"]
  E --> F["ORDER BY: sort"]
```

When `WHERE` works, there are no piles yet. So there's no sum that it could look at. For piles, there's `HAVING`:

```sql
SELECT shop, SUM(price) AS total
FROM orders
GROUP BY shop
HAVING SUM(price) > 5000
ORDER BY shop;
```

Two shops come back: Lake Road with 15,350 and Old Market with 11,650. Now compare two questions that sound almost the same:

| Question | Filter | Answer |
|---|---|---|
| Which shops bring in more than 5,000? | `HAVING SUM(price) > 5000` | Lake Road, Old Market |
| How many orders of 4,000 or more does each shop have? | `WHERE price >= 4000` | Lake Road 2, Old Market 2 |

**The fact that decides:** do you test one row, or the whole pile? One price is a row: `WHERE`. A sum or a count is a pile: `HAVING`.

If both would work, take `WHERE`. For example, `shop <> 'Station'` can stand in both places. In `WHERE`, the database leaves these rows out early and has less to add up.

## Pile by number, not by name

There's good news, too. Sunita wants to send a small thank-you to everybody who has ordered more than once. Neha joins the customers and counts:

```sql
SELECT c.name, COUNT(*) AS orders
FROM orders o
JOIN customers c ON c.id = o.customer_id
GROUP BY c.name
HAVING COUNT(*) > 1
ORDER BY c.name;
```

| name | orders |
|---|---|
| Geeta | 2 |
| Lata | 2 |
| Raju | 2 |

> **Kavya:** "Raju? Which one? I know him now. I know both of them!"

Two people with the same name fell into one pile. Each Raju has one order. The rule from chapter 2 is true here as well: a name isn't a person. Group by the key, and take the name along:

```sql
SELECT c.id, c.name, COUNT(*) AS orders
FROM orders o
JOIN customers c ON c.id = o.customer_id
GROUP BY c.id, c.name
HAVING COUNT(*) > 1
ORDER BY c.id;
```

Now only Lata and Geeta come back. Why is `c.name` in `GROUP BY`, too? Because you want to show it. It doesn't make more piles: each `id` has only one name. PostgreSQL would also accept `GROUP BY c.id` alone, because `id` is the primary key. Azure SQL wouldn't, so write both.

## Add up first, then join

Now back to ten o'clock. Where did the 30,050 come from? This was Neha's first query. She wanted to be careful, and count only orders that people have paid something for:

```sql
SELECT o.shop, SUM(o.price) AS total
FROM orders o
JOIN payments p ON p.order_id = o.id
GROUP BY o.shop;
```

By now, Nisha has typed in the payments of all three shops. Most people pay 500 when they order and the rest when they fetch the garment. That makes two payments, so the join makes two rows, and the price goes into the pile **twice**. The two lehengas alone bring 14,700 too much. And Lata's kurta, order 112, has no payment. So it isn't in any pile.

You know this from chapter 2: a join gives one row for each pair. In a list, you can see the double row. In a sum, you can't.

The repair has two steps. First make one row for each order. Then join:

```sql
WITH paid AS (
  SELECT order_id, SUM(amount) AS amount
  FROM payments
  GROUP BY order_id
)
SELECT o.id, o.price, p.amount AS paid
FROM orders o
LEFT JOIN paid p ON p.order_id = o.id
ORDER BY o.id;
```

- `WITH paid AS (...)` gives the result of the first query a name. For the second query, `paid` is like a table.
- In `paid`, each order is there only once. So the join can't double anything.
- `LEFT JOIN` keeps the order without a payment.

The answer has 12 rows again: one for each order.

> **Rule:** If you add up a column, its rows must not have more than one partner in any joined table. If they have, make the other side small first.

## Nothing isn't zero

Now Sunita asks what she has wanted to know since Friday: who still has to pay how much? Neha takes the same query and calculates:

```sql
WITH paid AS (
  SELECT order_id, SUM(amount) AS amount
  FROM payments
  GROUP BY order_id
)
SELECT o.id, o.price,
       COALESCE(p.amount, 0)           AS paid,
       o.price - COALESCE(p.amount, 0) AS still_open
FROM orders o
LEFT JOIN paid p ON p.order_id = o.id
WHERE o.price > COALESCE(p.amount, 0)
ORDER BY still_open DESC, o.id;
```

| id | price | paid | still_open |
|---|---|---|---|
| 105 | 4200 | 500 | 3700 |
| 112 | 900 | 0 | 900 |
| 103 | 900 | 500 | 400 |
| 107 | 900 | 500 | 400 |
| 111 | 800 | 500 | 300 |
| 102 | 650 | 500 | 150 |

`COALESCE(p.amount, 0)` means: take the amount, and if it's empty, take 0. Without it, order 112 disappears. 900 minus "unknown" is unknown, and the doorkeeper in `WHERE` sends unknown away.

The same thing happens in three other places:

- **`SUM` of no rows is empty, not 0.** If no order fits your filter, the total is an empty field. Only `COUNT` gives 0.
- **`COUNT(*)` after a `LEFT JOIN` is never 0.** An order without a payment still has one row. So count the other side: `COUNT(p.id)` gives 0 for order 112.
- **A group without rows has no line.** Do you want to see it with a zero? Then begin with the table that has them all, and use `LEFT JOIN`.

## Two counts side by side

Sunita wants to see one more thing: how many big and how many small orders does each shop have? You don't need two queries. Put a condition behind each count:

```sql
SELECT shop,
       COUNT(*) FILTER (WHERE price >= 4000) AS big,
       COUNT(*) FILTER (WHERE price < 1000)  AS small
FROM orders
GROUP BY shop
ORDER BY shop;
```

| shop | big | small |
|---|---|---|
| Lake Road | 2 | 1 |
| Old Market | 2 | 4 |
| Station | 0 | 3 |

`FILTER` works for only one count. A condition in `WHERE` works for all of them. That's why Station is still there, with a real 0. With `WHERE price >= 4000`, it would have no line at all.

Not every database knows `FILTER`. This form works almost everywhere:

```sql
SELECT shop,
       COUNT(CASE WHEN price >= 4000 THEN 1 END) AS big
FROM orders
GROUP BY shop
ORDER BY shop;
```

`CASE` gives a 1 for a big order and an empty field for the others. And `COUNT` leaves out empty fields.

> **Watch out!** Don't write `ELSE 0` here. `COUNT` also counts a zero, because a zero isn't empty. Then you get all orders: 3, 6 and 3.

## A last line with the total

For her talk with the landlord, Sunita wants one sheet: the three shops, and the grand total below. `ROLLUP` adds this line:

```sql
SELECT CASE WHEN GROUPING(shop) = 1 THEN 'All shops'
            ELSE shop END AS shop,
       COUNT(*)   AS orders,
       SUM(price) AS total
FROM orders
GROUP BY ROLLUP (shop)
ORDER BY GROUPING(shop), total DESC;
```

| shop | orders | total |
|---|---|---|
| Lake Road | 3 | 15350 |
| Old Market | 6 | 11650 |
| Station | 3 | 2350 |
| All shops | 12 | 29350 |

- `GROUP BY ROLLUP (shop)` makes a pile for each shop, and one more pile with everything.
- In the extra line, `shop` is empty, because the line stands for no single shop.
- `GROUPING(shop)` is 1 only in that extra line. So you can give it a name and put it at the end.

> **When is it better without `ROLLUP`?** When a program reads your answer, and not a person. A program may add up the column, and then the total is in it twice.

## Messages and silent mistakes

These are the mistakes from Neha's Tuesday. The first four stop you. The last three don't:

| What Neha wrote | What the database did | What it means |
|---|---|---|
| `SELECT shop, garment ... GROUP BY shop` | column "orders.garment" must appear in the GROUP BY clause or be used in an aggregate function | There's no single garment for the whole pile |
| `WHERE SUM(price) > 5000` | aggregate functions are not allowed in WHERE | The piles don't exist yet. Use `HAVING` |
| `HAVING total > 5000` | column "total" does not exist | The new name comes later, in `SELECT`. Repeat `SUM(price)` |
| `SUM(garment)` | function sum(text) does not exist | You can't add up words. Did you want to count? |
| `JOIN payments`, then `SUM(o.price)` | Lake Road 30050 | Two payments, so the price is in the sum twice |
| `GROUP BY c.name` | Raju has 2 orders | Two people in one pile |
| `SUM(price) / SUM(hours)` with empty hours | Old Market 242 | Money of 6 orders, hours of only 4 |

For the last three, only a second way to the same number helps: the grand total, a small sample by hand, or a count of the rows.

## The same groups on Azure SQL

`GROUP BY`, `HAVING`, `COUNT`, `SUM`, `ROLLUP` and `WITH` work in PostgreSQL, in Azure SQL Database and in SQL Server. The differences are small, but one of them changes your numbers without a word:

| What you want | PostgreSQL | Azure SQL and SQL Server |
|---|---|---|
| Average of whole numbers | `AVG(price)` gives 2445.83 | `AVG(price)` gives 2445. The rest is cut off. Write `AVG(1.0 * price)` |
| A count with a condition | `COUNT(*) FILTER (WHERE ...)` | There's no `FILTER`. Use `COUNT(CASE WHEN ... THEN 1 END)` |
| Group by a new name from `SELECT` | Allowed | Not allowed. Repeat the calculation in `GROUP BY` |
| One line for each month | `date_trunc('month', day)` | `DATETRUNC(month, day)`, from SQL Server 2022 on and in Azure SQL Database |

> 🔗 **Later:** a sum over many millions of rows takes time, even in a good database. Tables for reports are built in another way. That's the topic of the last chapter of this track.

## Production checklist: before you send a sum

A wrong sum looks as good as a right one. So go through these points:

- [ ] I know what one row is before I group: one order, one payment or one customer.
- [ ] I have the grand total from a simple query, and my parts add up to it.
- [ ] No row that I add up has more than one partner in a joined table.
- [ ] I group by the key, not by a name.
- [ ] I know which columns can be empty, and what `COUNT`, `AVG` and `SUM` do with them.
- [ ] In a division, both parts come from the same rows.
- [ ] I checked one small group by hand.

## Interview corner

Interviewers like this topic, because everybody can write a `GROUP BY`. Few people check it.

**1. What's the difference between `WHERE` and `HAVING`?**

<details><summary>Show answer</summary>

`WHERE` filters single rows before the groups are made. `HAVING` filters groups after the counting. So a test on `SUM` or `COUNT` must stand in `HAVING`.

If a test is about one row, I put it in `WHERE`, because then the database has fewer rows to add up.

</details>

**2. Explain `COUNT(*)`, `COUNT(column)` and `COUNT(DISTINCT column)`.**

<details><summary>Show answer</summary>

`COUNT(*)` counts rows. `COUNT(column)` counts the rows where this column isn't NULL. `COUNT(DISTINCT column)` counts the different values.

After a `LEFT JOIN`, I count a key of the right table. `COUNT(*)` would give 1 for a customer without any order.

</details>

**3. The revenue in a report is too high since somebody added a table. How do you find the reason?**

<details><summary>Show answer</summary>

I take the grand total from the orders alone. Then I add the joins one by one and look where the total changes. The new table has several rows for one order, so its price is added several times.

I repair it by adding up the new table for each order first, and then joining. `SUM(DISTINCT price)` isn't a repair: two orders can have the same price.

</details>

**4. How do you show all customers with their number of orders, also those with zero?**

<details><summary>Show answer</summary>

I begin with `customers`, use `LEFT JOIN orders`, group by the customer's `id` and name, and take `COUNT(o.id)`. A test on the orders belongs in `ON`, not in `WHERE`, or the customers with zero are gone.

</details>

## Check your understanding

**1. Why may `price` not stand alone in `SELECT` if you group by `shop`?**

<details><summary>Show answer</summary>

One line stands for several orders with different prices. The database can't choose one. Put `price` into `SUM`, `MIN` or `AVG`, or group by it.

</details>

**2. You want the shops with at least five orders. `WHERE` or `HAVING`?**

<details><summary>Show answer</summary>

`HAVING COUNT(*) >= 5`. The number of orders belongs to the whole pile, not to one row.

</details>

**3. Two shops have the averages 10 and 20. Is the average of all orders 15?**

<details><summary>Show answer</summary>

Only if both shops have the same number of orders. Otherwise, take the sum of all prices and divide it by the number of all orders.

</details>

**4. A query says that a shop without orders has `COUNT(*)` = 1. What happened?**

<details><summary>Show answer</summary>

There's a `LEFT JOIN`. The shop still has one row, with empty order columns, and `COUNT(*)` counts this row. Use `COUNT(o.id)`.

</details>

## Key takeaways

At a quarter to six, Sunita calls the landlord. "I'm staying." At Station, Pankaj makes tea for the whole platform. And the list from ten o'clock hangs on Neha's wall, with a big red question mark.

- An aggregate function makes one value out of many rows. `GROUP BY` makes one line for each pile.
- Each column in `SELECT` is either in `GROUP BY` or inside an aggregate function.
- `WHERE` tests rows, before the piles. `HAVING` tests piles, after the counting.
- `COUNT(*)` counts rows, `COUNT(column)` leaves out empty fields, and so does `AVG`.
- Add up first, then join. A sum hides its double rows.
- Get the grand total first. The parts must add up to it.

## Next steps

- Go on with the story: [Ch 4 · Queries inside queries](#sql-subqueries). It's Wednesday, the street closes at six, and an empty list says that everybody knows.
- Practise now, in the browser: [The tailor with an order that didn't exist](#labs/lab-sql-first-groups). It takes 20 minutes, and the page checks your query.
- A harder one after that: [The customer who paid 2,400 for an order of 1,200](#labs/lab-sql-join-multiplies).
- Read again why a join doubles rows: [Ch 2 · Join two tables](#sql-joins).

## Sources

- PostgreSQL documentation: [Aggregate functions](https://www.postgresql.org/docs/current/functions-aggregate.html)
- PostgreSQL documentation: [Tutorial, aggregate functions, WHERE and HAVING](https://www.postgresql.org/docs/current/tutorial-agg.html)
- PostgreSQL documentation: [GROUP BY, HAVING and grouping sets](https://www.postgresql.org/docs/current/queries-table-expressions.html)
- Microsoft Learn: [SELECT, GROUP BY clause](https://learn.microsoft.com/en-us/sql/t-sql/queries/select-group-by-transact-sql)
- Microsoft Learn: [AVG](https://learn.microsoft.com/en-us/sql/t-sql/functions/avg-transact-sql)
- Microsoft Learn: [COUNT](https://learn.microsoft.com/en-us/sql/t-sql/functions/count-transact-sql)
- Microsoft Learn: [DATETRUNC](https://learn.microsoft.com/en-us/sql/t-sql/functions/datetrunc-transact-sql)
