---
title: Ch 4 · Queries inside queries
track: SQL and Data Modelling from Zero
date: 2026-12-28
summary: Learn to use the answer of one query inside another one, with IN, EXISTS, WITH and a query in FROM. See how one empty field makes NOT IN say "nobody". Told in a tailor's shop whose street closes at six. Every query on the page ran on a real PostgreSQL.
---

The street closes at six, for three days. Who has a garment in the shop and doesn't know about it yet? Neha asks the database, and the answer is empty. Everybody is glad. Forty minutes later, a man calls who knows nothing. After this page, you can put one question inside another one. And you know when an empty list is really empty.

## Learning objectives

After reading this page, you'll be able to:

- Use the answer of one query inside another query.
- Choose between `IN`, `EXISTS` and `JOIN`.
- Explain why `NOT IN` can give an empty list, and write it in a safe way.
- Compare each row with its own group.
- Cut a long query into steps with `WITH`.
- Test an empty answer before somebody acts on it.

## In short

A **subquery** is a query in brackets inside another query. It can stand in four places, and each place expects something different:

- After `=` or `>`: exactly one value. For example, the average price.
- After `IN`: a list of values. For example, the numbers of all orders that got a message.
- After `EXISTS`: only a yes or a no. Is there at least one row?
- After `FROM`: a whole table that lives for one moment.

The big trap has a name: `NOT IN`. If the inner list holds one empty field, the outer query gives back **no rows at all**, and no error. So for the question "Who has none?", take `NOT EXISTS`.

`WITH` puts a subquery at the top and gives it a name. Then you read the query from top to bottom, like a recipe.

You need [Ch 3 · Groups and sums](#sql-grouping) for this page: `SUM`, `AVG` and `GROUP BY`. You also need the empty field from [chapter 1](#sql-select).

## Words you need

| Word | Simple meaning |
|---|---|
| Subquery | A query in brackets inside another query |
| Outer query | The query around it |
| Inner query | Another word for the subquery |
| Scalar | Exactly one value: one row and one column |
| `IN` | Is this value in the list? |
| `EXISTS` | Is there at least one row? |
| Correlated subquery | An inner query that uses a value from the current row of the outer query |
| Derived table | A subquery in `FROM` |
| Common table expression (CTE) | A subquery with a name, written with `WITH` |

## Wednesday, 15:50: the list was empty

Monday's rain broke a water pipe under the street in Old Market. The city wants to repair it. At six this evening, the street closes, and it stays closed until Saturday. Until then, nobody can reach the shop.

At noon, Kavya began to write to all customers whose garments are still there. Each message is a row in a new table. Then the shop filled up, and she lost her place.

> **Kavya:** "Neha, who hasn't got a message yet?"

At ten past three, Neha asks the database. The answer has no rows.

> **Neha:** "Nobody! They all know."

Kavya makes tea. At ten to four, the phone rings.

> **Babu:** "Is my suit ready? My train goes at half past seven tonight, and my daughter gets married on Friday. I'll be there at half past six."
>
> **Kavya:** "At half past six? But the street closes at six! We wrote to you."
>
> **Babu:** "No, you didn't."

He's right. There are two hours and ten minutes left. And if the list was wrong about Babu, who else is missing? This page is the way to the right list.

## A question inside a question

Nisha begins with an easy question, to calm Neha down: "Which garments cost more than the average?" Until now, Neha would have done it in two steps. She asks for the average and gets 2446. Then she types this number into a second query.

That works today. Tomorrow there are new orders, and the 2446 in her query is old. Nobody would notice.

So put the first question **into** the second one:

```sql
SELECT id, garment, price
FROM orders
WHERE price > (SELECT AVG(price) FROM orders)
ORDER BY price DESC, id;
```

| id | garment | price |
|---|---|---|
| 104 | Lehenga | 7800 |
| 108 | Lehenga | 6900 |
| 101 | Suit | 4200 |
| 105 | Suit | 4200 |

This drawing shows the way of the answer:

```mermaid
flowchart LR
  A["Inner query: average price"] -->|"one number"| B["Outer query: test each order"]
  C["12 orders"] --> B
  B --> D["4 dear orders"]
```

- The part in brackets is the **subquery**. The rest is the outer query.
- Read it from the inside out: first the average, then the comparison.
- The number is always fresh, because the database calculates it again each time.

You know this from the kitchen. "Take as much rice as fits in the red cup" holds a small question inside: how much fits in the red cup? First you fill the cup. Then you cook.

> **Rule:** You can run the inner query alone. Do it first, and look at its answer.

## Exactly one value, or an error

After `=`, `<` or `>`, there must be one value. So the inner query must give back one column and one row at most. Neha tries it with a name:

```sql
SELECT id, garment
FROM orders
WHERE customer_id = (SELECT id FROM customers WHERE name = 'Raju');
```

The database refuses: `more than one row returned by a subquery used as an expression`. There are two customers called Raju, and the order can't belong to both.

This error is a friend. It says loudly that a name isn't a key. The dangerous case is the opposite one. Neha writes the name in another way:

```sql
SELECT id, garment
FROM orders
WHERE customer_id = (SELECT id FROM customers WHERE name = 'Rajoo');
```

There's no customer called Rajoo. The inner query gives back nothing, and here "nothing" becomes an empty field. A comparison with an empty field is never true. So the list is empty, without any error.

| The inner query gives | What happens after `=` |
|---|---|
| One value | The normal case |
| Two rows or more | An error |
| Two columns | An error: `subquery must return only one column` |
| No row | An empty field, and so no rows and **no error** |

> **Watch out!** This query runs for a year without a problem. Then a second Raju comes in, and it breaks. Only two things give one value for sure: a test on the primary key, and an aggregate function without `GROUP BY`.

## IN: one of a list

Now to the messages. This is Kavya's new table:

| id | order_id | text |
|---|---|---|
| 1 | 112 | Please fetch your kurta before seven. |
| 2 | 112 | Sorry: before six, not seven! |
| 3 | (empty) | The street closes at six today. |
| 4 | 107 | Your kurta goes to Lake Road. |

`order_id` says which order a message belongs to. Remember line 3. Kavya wrote it for the paper on the shop door. It belongs to no order, so the field is empty.

Which orders got a message? The inner query gives more than one value now. So `=` doesn't fit any more, but `IN` does:

```sql
SELECT id, garment
FROM orders
WHERE id IN (SELECT order_id FROM messages)
ORDER BY id;
```

Two rows come back: 107 and 112, both kurtas.

- `IN` asks: "Is my value in this list?"
- 112 is in the list twice. That doesn't matter. The question is only "in it, or not".
- The empty field doesn't matter here, either. If 107 is in the list, it's in the list.

You know `IN` from chapter 1, with a list typed by hand: `status IN ('ready', 'collected')`. Now the database writes the list itself.

## NOT IN and the empty field

So for the opposite question, you only need a `NOT`. That's what Neha thought at ten past three. She took the garments that are still in Old Market:

```sql
SELECT id, garment
FROM orders
WHERE shop = 'Old Market'
  AND status <> 'collected'
  AND id NOT IN (SELECT order_id FROM messages);
```

No rows. But four garments are still in that shop: 105, 107, 111 and 112. Only two of them got a message. So two should come back.

Follow Babu's order through the test. 105 `NOT IN` (112, 112, empty, 107) means that all of these must be true:

| Comparison | Answer |
|---|---|
| 105 is not 112 | true |
| 105 is not empty | **unknown** |
| 105 is not 107 | true |
| All together | **unknown** |

An empty field means "I don't know". Is the unknown number perhaps 105? Nobody can say. So the database can't promise that 105 isn't in the list. And `WHERE` lets through only what is true for sure.

That happens to **every** order, not only to Babu's. One empty field, and the list can never have a row:

```mermaid
flowchart LR
  A["Order 105"] --> B{"Is it in the list?"}
  C["112, 107, empty"] --> B
  B -->|"found"| D["No: leave it out"]
  B -->|"not found, but one is empty"| E["Unknown: leave it out"]
```

The first repair is to keep empty fields out of the inner list:

```sql
SELECT id, garment
FROM orders
WHERE shop = 'Old Market'
  AND status <> 'collected'
  AND id NOT IN (SELECT order_id
                 FROM messages
                 WHERE order_id IS NOT NULL)
ORDER BY id;
```

Now two rows come back: 105 and 111.

> **Kavya:** "One sheet of paper on the door, and Babu misses his train?"
>
> **Nisha:** "Yes. And at noon, before you wrote it, the same query was right."

## NOT EXISTS: is there no such row?

The repair works, but you must remember it each time. There's a form that doesn't have this trap. `EXISTS` doesn't compare lists. It asks only: "Is there at least one row?"

```sql
SELECT c.name, c.phone, o.garment
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.shop = 'Old Market'
  AND o.status <> 'collected'
  AND NOT EXISTS (SELECT 1
                  FROM messages m
                  WHERE m.order_id = o.id)
ORDER BY o.id;
```

| name | phone | garment |
|---|---|---|
| Babu | 4454 | Suit |
| Sonu | 4509 | Shirt |

- Look at `m.order_id = o.id`. The `o` comes from the **outer** query. For each order, the inner query looks for messages of exactly this order.
- For order 105, it finds no row. So `NOT EXISTS` is true, and Babu is on the list.
- The paper on the door has an empty `order_id`. It never equals 105, so it isn't found. It does no harm.
- `SELECT 1` looks strange. But `EXISTS` doesn't look at the columns, only at whether there's a row. So people write any short thing there.

Think of a doorkeeper with a guest list. `NOT IN` wants a promise that no name on the list is yours, and one name can't be read. `NOT EXISTS` only asks: "Did you find this name?"

> **Kavya:** "Sonu, too! I'll call him. And Babu's suit has to leave this street before six."

> **Rule:** For "Who has none?", write `NOT EXISTS`. Then an empty field can't empty your list.

## IN, EXISTS or JOIN: what decides

You could also ask for the orders with a message by using a join. Neha tries it:

```sql
SELECT o.id, o.garment
FROM orders o
JOIN messages m ON m.order_id = o.id
ORDER BY o.id;
```

Three rows come back: 107, 112 and 112 again. Lata got two messages, so there are two pairs. You know this from chapter 2. `IN` and `EXISTS` never do that. They only test each order, and an order can't become two.

| Your question | Best choice | Why not the others |
|---|---|---|
| Do you want to **show** a column of the other table? | `JOIN` | A test in `WHERE` can't give you its columns |
| Is there at least one row? | `EXISTS` or `IN` | A join doubles your rows if there are two |
| Is there no row? | `NOT EXISTS` | `NOT IN` breaks with one empty field |
| Is the value in a short list that you type? | `IN` | The others are only longer |

**The fact that decides:** do you need something **from** the other table, or only a yes or a no **about** it?

Some people write a join and then `DISTINCT`, to throw the double rows away again. The list is right then. But the database first makes rows and then removes them, and the reader asks why. And a `SUM` would already be wrong.

The `LEFT JOIN` with `IS NULL` from chapter 2 gives the same rows as `NOT EXISTS`. Both are fine. `NOT EXISTS` says the question more clearly.

## The column that came from outside

It's twenty past four. Neha doesn't trust her lists any more, and that's good. She wants to see all customers who got a message, as a check. She writes quickly:

```sql
SELECT id, garment
FROM orders
WHERE customer_id IN (SELECT customer_id FROM messages);
```

All 12 orders come back. So everybody got a message?

> **Nisha:** "Read me the columns of `messages`, please."
>
> **Neha:** "`id`, `order_id`, `text`. Oh. There's no `customer_id`!"

Why is there no error? A subquery can see the columns of the outer query. That's what makes `m.order_id = o.id` possible. The database looks for `customer_id` in `messages` and doesn't find it. So it looks outside, in `orders`, and there it is. Now the test means: "Is my customer number equal to my own customer number?" That's always true.

The repair is a habit. Give each table a short name, and write it in front of each column:

```sql
SELECT o.id, o.garment
FROM orders o
WHERE o.customer_id IN (SELECT m.customer_id FROM messages m);
```

Now the database helps: `column m.customer_id does not exist`.

> **Watch out!** Imagine this mistake in a `DELETE`. It would delete every order. So first write it as a `SELECT`, look at the rows, and only then make a `DELETE` out of it.

## One question for each row

Sunita is at Lake Road, and she thinks ahead. The garments will lie in other shops for three days. Each shop has one cupboard with a lock.

> **Sunita:** "Which pieces are dear? They go into the cupboard."

Neha takes the average of all orders, 2446. Only Babu's suit is above it. But Station makes only small things. A kurta for 900 is one of its best pieces, and no kurta ever gets into the cupboard.

So each piece should be compared with the average of **its own shop**:

```sql
SELECT o.id, o.shop, o.garment, o.price
FROM orders o
WHERE o.status <> 'collected'
  AND o.price > (SELECT AVG(x.price)
                 FROM orders x
                 WHERE x.shop = o.shop)
ORDER BY o.id;
```

| id | shop | garment | price |
|---|---|---|---|
| 103 | Station | Kurta | 900 |
| 105 | Old Market | Suit | 4200 |

This is a **correlated subquery**. "Correlated" means that the inner query needs something from the outer row. Here it's the shop.

- For order 103, the inner query calculates the average of Station: 783. 900 is more, so the row stays.
- For order 105, it calculates the average of Old Market: 1942. 4,200 is more, so the row stays.
- The same table is there twice, as `o` and as `x`. `o` is the row that you test. `x` is all the rows that you compare it with.

You can't run this inner query alone, because it doesn't know what `o.shop` is. To test it, put in a real value: `WHERE x.shop = 'Station'`.

## How often does the inner query run?

> **Neha:** "If it calculates an average for each row, isn't that slow?"

Good question. You don't have to guess. `EXPLAIN ANALYZE` runs the query and shows what the database did. This is the important part of two real plans for our 12 orders:

| Query | What the plan says | Inner query ran |
|---|---|---|
| Compared with the average of all orders | `InitPlan 1`, `loops=1` | Once |
| Compared with the average of its own shop | `SubPlan 1`, `loops=6` | Six times |

- The first inner query doesn't need anything from outside. One run is enough for all rows.
- The second one ran once for each garment that isn't collected yet. There are six of them.

Six times is nothing. But with a million rows, the inner query could run a million times. And in our case, each run reads the whole table.

That doesn't always happen. The database may turn a subquery into a join by itself. It did so with our `NOT EXISTS`: the plan shows an `Anti Join`, and each table was read only once. Microsoft writes about SQL Server that a subquery and an equal query without one are usually equally fast.

> **Rule:** Write the clearest query first. Then look at the plan. If you see a high number behind `loops`, calculate the averages once for each shop, and join them.

How to read a plan step by step is a topic of its own: [Execution plans](#db-execution-plans).

## A query in FROM: a table for one moment

While Kavya packs the suit, Sunita fills in a form from the city. One field asks: "What does a customer spend with you on average?"

Neha wants to answer quickly with `AVG(price)`. But that's the average of an **order**. Geeta has two orders, and so has Lata. First, each customer needs one sum. Then you can take the average of these sums.

Two functions inside each other don't work. For `AVG(SUM(price))`, the database says: `aggregate function calls cannot be nested`. You need two steps, one after the other:

```sql
SELECT ROUND(AVG(t.total)) AS average
FROM (
  SELECT customer_id, SUM(price) AS total
  FROM orders
  GROUP BY customer_id
) AS t;
```

The answer is 2935, not 2446.

- The query in brackets gives back ten rows, one for each customer.
- For the outer query, that's a normal table with the name `t`.
- When the query is done, the table is gone. Nothing was saved.

Such a table is called a **derived table**. Give it a name, even if your database doesn't ask for one. Without a name, you can't write `t.total`.

> **Which average is right?** Both are. 2,446 is the average order, and 2,935 is the average customer. Say which one you mean, always.

## WITH: steps with names

Now Sunita wants the names: which customers spent more than the average customer? With brackets, Neha would have to write the sums twice. And you'd read the query from the middle to the outside.

You saw `WITH` in the last chapter. It puts the steps at the top and gives each one a name:

```sql
WITH per_customer AS (
  SELECT customer_id, SUM(price) AS total
  FROM orders
  GROUP BY customer_id
)
SELECT c.name, p.total
FROM per_customer p
JOIN customers c ON c.id = p.customer_id
WHERE p.total > (SELECT AVG(total) FROM per_customer)
ORDER BY p.total DESC, c.id;
```

| name | total |
|---|---|
| Geeta | 8450 |
| Radha | 6900 |
| Raju | 4200 |
| Babu | 4200 |

This drawing shows the steps:

```mermaid
flowchart LR
  A["12 orders"] --> B["per_customer: 10 sums"]
  B --> C["Average of the sums"]
  B --> D["Compare each sum"]
  C --> D
  D --> E["4 customers"]
```

- `per_customer` is written once and used twice.
- With a comma, you can add more steps. Each step can use the steps before it.
- You can test each step alone. That's the biggest help when a number is wrong.

> **Subquery or `WITH`?** For one short value, brackets are fine. Take `WITH` if you need a step twice, or if you have to scroll to find the closing bracket.

## A query in SELECT: one value beside each row

Ten to five. Kavya wants one sheet for the door: each garment, how many messages it got, and what the last one said. A subquery can also stand in `SELECT`. Then it gives one value for each row:

```sql
SELECT o.id, o.garment,
       (SELECT COUNT(*)
        FROM messages m
        WHERE m.order_id = o.id) AS messages,
       (SELECT m.text
        FROM messages m
        WHERE m.order_id = o.id
        ORDER BY m.id DESC
        LIMIT 1)                 AS newest
FROM orders o
WHERE o.shop = 'Old Market'
  AND o.status <> 'collected'
ORDER BY o.id;
```

| id | garment | messages | newest |
|---|---|---|---|
| 105 | Suit | 0 | (empty) |
| 107 | Kurta | 1 | Your kurta goes to Lake Road. |
| 111 | Shirt | 0 | (empty) |
| 112 | Kurta | 2 | Sorry: before six, not seven! |

- No order is lost, and none is doubled. The subquery can only add a value, never a row.
- `COUNT(*)` gives a real 0 here, because the inner query counts inside its own small world.
- `ORDER BY` with `LIMIT 1` means "only the newest". Without it, Lata's two messages would give an error.

> **Is this always the best way?** For two values, yes. For five values, the database asks the same table five times for each row. "The newest row of each group" is so common that there's a better tool for it: window functions, the topic of the next chapter.

## Zero rows is a question, not an answer

At ten past three, the wrong list looked like good news. That's why nobody checked it. An empty list can mean three things:

1. There's really nobody.
2. The query asks something else than you think.
3. An empty field has made the test unknown.

The database shows all three in the same way: no rows. But there's a quick test. You did it with the money in the last chapter. **The parts must add up to the whole:**

| Question | Neha's first list | The right list |
|---|---|---|
| Garments still in Old Market | 4 | 4 |
| With a message | 2 | 2 |
| Without a message | 0 | 2 |
| Do the parts fit? | 2 and 0 aren't 4 | 2 and 2 are 4 |

A second test is even quicker. Take one case that you **know**, and look for it. Sonu's shirt was still under the needle, so Kavya was sure that she hadn't written to him. One question, "Is Sonu on it?", and the mistake would have been found at quarter past three.

> **Neha:** "I checked the sum yesterday because it was too high. Today there was nothing to look at."
>
> **Nisha:** "That's what makes an empty list so dangerous."

## Messages and silent mistakes

These are the mistakes from Neha's Wednesday. The first four stop you. The last four don't:

| What Neha wrote | What the database did | What it means |
|---|---|---|
| `customer_id = (SELECT id ... 'Raju')` | more than one row returned by a subquery used as an expression | There are two. Use `IN`, or ask with the key |
| `id IN (SELECT order_id, text ...)` | subquery has too many columns | One value is compared, so one column must come |
| `AVG(SUM(price))` | aggregate function calls cannot be nested | Two steps: first the sums, then the average |
| `m.customer_id` | column m.customer_id does not exist | The short name found the mistake |
| `NOT IN` with an empty field | No rows | The test is unknown for every row. Use `NOT EXISTS` |
| `IN (SELECT customer_id FROM messages)` | All 12 rows | The column came from outside. Write short names |
| `= (SELECT ... 'Rajoo')` | No rows | The inner query found nothing |
| `JOIN` for a yes-or-no question | 112 is there twice | Use `EXISTS` |

## The same queries on Azure SQL

`IN`, `EXISTS`, subqueries and `WITH` work in PostgreSQL, in Azure SQL Database and in SQL Server. The trap with `NOT IN` and the column from outside are the same there, too. These things are different:

| What you want | PostgreSQL | Azure SQL and SQL Server |
|---|---|---|
| The newest row in a subquery | `ORDER BY ... LIMIT 1` | `SELECT TOP (1) ... ORDER BY ...` |
| `ORDER BY` in a subquery | Allowed | Only together with `TOP` or `OFFSET` |
| Use a `WITH` step twice | Calculated once and kept for this query | Calculated again each time. For a big step, use a temporary table |
| A statement before `WITH` | Ends with a semicolon, as always | It **must** end with a semicolon, or you get an error |
| A subquery in `FROM` that uses the row before it | `CROSS JOIN LATERAL (...)` | `CROSS APPLY (...)` |

> 🔗 **For experts:** if PostgreSQL uses a `WITH` step only once, it normally puts it into the outer query and plans both together. With `MATERIALIZED`, you can make it calculate the step separately. You rarely need that.

## Production checklist: before you trust an empty list

- [ ] I ran the inner query alone and looked at its rows.
- [ ] For "Who has none?", I use `NOT EXISTS`, not `NOT IN`.
- [ ] Each table has a short name, and it stands in front of each column.
- [ ] After `=`, the inner query gives one value for sure: a key, or one aggregate function.
- [ ] The rows with and the rows without add up to all rows.
- [ ] I looked for one case that I know.
- [ ] For many rows, I looked at the plan and at `loops`.

## Interview corner

`NOT IN` with an empty field is one of the best-known SQL interview questions. Many people know the rule. Fewer can explain the reason.

**1. A query with `NOT IN` suddenly returns no rows. What do you check first?**

<details><summary>Show answer</summary>

I check if the inner query returns a NULL. `x NOT IN (1, NULL)` means "x isn't 1 and x isn't NULL". The second comparison is unknown, so the whole test is never true, and no row comes back.

I rewrite it with `NOT EXISTS`. If the column should never be empty, I also ask for a `NOT NULL` rule on the table.

</details>

**2. When do you use `EXISTS`, and when a join?**

<details><summary>Show answer</summary>

If I need columns from the other table, I join. If I only need to know whether a row exists, I use `EXISTS`. It keeps one row for each outer row, even if there are ten partners. And the database can stop at the first one that it finds.

</details>

**3. What's a correlated subquery, and when is it a problem?**

<details><summary>Show answer</summary>

Its inner query uses a value from the current outer row. So, in principle, it runs once for each row. With few rows or a good index, that's fine. With many rows, I look at the plan. If the database really runs it for each row, I calculate all groups once in a `WITH` step and join them.

</details>

**4. Is a `WITH` query faster than a subquery?**

<details><summary>Show answer</summary>

Not by itself. It's mainly easier to read. In PostgreSQL, a step that is used twice is normally calculated only once, and a step that is used once is planned together with the outer query. SQL Server doesn't keep the result, so it calculates the step again for each use.

</details>

## Check your understanding

**1. What can a subquery after `=` give back at most?**

<details><summary>Show answer</summary>

One row with one column. With more rows, you get an error. With no row, the value is an empty field, and the comparison is never true.

</details>

**2. The inner list is 3, 7 and an empty field. Is 5 `NOT IN` this list?**

<details><summary>Show answer</summary>

The answer is unknown. The empty field could stand for 5. So `WHERE` leaves the row out.

</details>

**3. An order has three messages. How often is it in the answer with `JOIN`, and how often with `EXISTS`?**

<details><summary>Show answer</summary>

Three times with `JOIN`, because there are three pairs. Once with `EXISTS`, because it only tests if there's at least one.

</details>

**4. Why does a wrong column name in a subquery sometimes give no error?**

<details><summary>Show answer</summary>

The database also looks for the name in the outer query. If it finds the column there, it takes that one. A short name in front, such as `m.customer_id`, turns the mistake into an error.

</details>

## Key takeaways

At quarter to six, Kavya runs out of Old Market with a suit in her arms, just before the barrier closes. At ten past seven, Babu tries it on at Station, between two platforms, and it fits. Good that this shop is still open.

- A subquery is a question inside a question. Run the inner one alone first.
- After `=`, it must give one value. After `IN`, it gives a list. After `EXISTS`, only a yes or a no.
- One empty field in the list makes `NOT IN` give back nothing. Use `NOT EXISTS`.
- Need a column from the other table? `JOIN`. Only a yes or a no? `EXISTS`.
- Write a short name in front of each column, or it may come from outside.
- `WITH` gives your steps names, and you can test them one by one.
- No rows isn't good news. It's a question.

## Next steps

- Go on with the story: [Ch 5 · Window functions](#sql-windows). It's Thursday, and a list says that money was missing for forty minutes.
- Practise now, in the browser: [Nobody is missing, says the list](#labs/lab-sql-first-subquery). It takes 20 minutes, and the page checks your query.
- A second story about the same trap: [The list that was suddenly empty](#labs/lab-sql-null-trap).
- A harder one after that: [The latest order of each customer](#labs/lab-sql-latest-row).
- Read again how parts and whole belong together: [Ch 3 · Groups and sums](#sql-grouping).

## Sources

- PostgreSQL documentation: [Subquery expressions, IN, NOT IN and EXISTS](https://www.postgresql.org/docs/current/functions-subquery.html)
- PostgreSQL documentation: [WITH queries](https://www.postgresql.org/docs/current/queries-with.html)
- PostgreSQL documentation: [Subqueries in FROM, and LATERAL](https://www.postgresql.org/docs/current/queries-table-expressions.html)
- PostgreSQL documentation: [Using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html)
- Microsoft Learn: [Subqueries](https://learn.microsoft.com/en-us/sql/relational-databases/performance/subqueries)
- Microsoft Learn: [WITH common_table_expression](https://learn.microsoft.com/en-us/sql/t-sql/queries/with-common-table-expression-transact-sql)
- Microsoft Learn: [FROM clause, with APPLY](https://learn.microsoft.com/en-us/sql/t-sql/queries/from-transact-sql)
