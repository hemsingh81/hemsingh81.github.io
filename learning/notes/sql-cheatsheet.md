---
title: SQL cheat sheet · Everything on one sheet
track: SQL and Data Modelling from Zero
date: 2026-12-28
summary: The ten chapters on one page. Find the right tool for your question, see one short example of each, and look up the empty field, the joins, the windows, the messages, the silent mistakes and the words that are different in Azure SQL.
---

"You may bring one sheet of paper," Nisha says on Friday. "One. On Monday at ten, I'll ask you about everything."

Neha has been at the tailor shops for four weeks. On Monday, her trial month is over. She has a notebook with ten pages, one for each chapter of this track. But she gave it away. So now she has a pencil, a train ride, and one empty sheet.

This page is what she wrote on it.

## Learning objectives

After reading this page, you'll be able to:

- Choose the right tool for a question in less than a minute.
- Say what an empty field does in ten different places.
- Find out why a sum is too high, or why a list is empty.
- Understand the most common messages of the database.
- Move a query from PostgreSQL to Azure SQL.

## In short

Use this page in three situations:

- **At work:** you know what you want, and you've forgotten how it's written.
- **When a number looks strange:** go to the mistakes without a message.
- **Before an interview:** read only the headings, and say aloud what you'd answer. Then look.

The chapters explain. This page only reminds you. Each topic has a link to the place where the story and the reasons are.

If you're new to SQL, don't begin here. Begin with [the story and its map](#sql-story).

## Monday, ten past eight: one sheet

The train is full. Neha has found a seat at the window. On her knees lies the October page of the shop's calendar. Kavya tore it off for her this morning. The back is white.

She wanted to copy her notebook. But Pankaj has the notebook, and he doesn't answer his phone. So she can only write down what she still knows.

She begins with `SELECT`, writes for a minute, and stops. That isn't how it began. No evening of the last four weeks began with a command. It always began with somebody who needed something.

So she turns the pencil round and rubs it all out. Then she writes one line at the top:

*What do they want from me?*

Forty minutes, one sheet. What must stand on it, and what may she leave out?

## The tables behind the examples

All examples on this page use the same small tables. They're from the shops of Silai Ghar:

| Table | One row is | Rows | Columns that we use |
|---|---|---|---|
| `orders` | One garment that somebody ordered | 12 | id, customer_id, shop, garment, status, price, hours, roll_id |
| `customers` | One person | 10 | id, name, phone |
| `rolls` | One roll of cloth | 5 | id, cloth, colour |
| `payments` | One payment for an order | 15 | id, order_id, amount |
| `messages` | One message to a customer | 4 | id, order_id, text |
| `cash` | One line in the cash book | 10 | id, booked_at, clerk, amount |

Two orders have no roll, because the customers brought their own cloth. Two orders have no hours yet. One message belongs to no order. These empty fields are small, and they cause most of the trouble on this page.

## What do they want from me?

Look for the sentence that you've just heard. Beside it stands the tool:

| Somebody asks | You need | Chapter |
|---|---|---|
| "Which ones are ready?" | `WHERE` | [1](#sql-select/h-where-keep-only-the-rows-you-need) |
| "Who's still waiting, the oldest first?" | `ORDER BY` | [1](#sql-select/h-order-by-never-trust-the-order-you-see) |
| "Where is no date?" | `IS NULL` | [1](#sql-select/h-how-to-ask-for-empty-fields) |
| "I need the phone numbers, too." | `JOIN` | [2](#sql-joins/h-join-put-two-rows-side-by-side) |
| "All orders, also those without a roll." | `LEFT JOIN` | [2](#sql-joins/h-left-join-keep-every-row-from-the-left) |
| "How much for each shop?" | `GROUP BY` | [3](#sql-grouping/h-group-by-one-line-for-each-shop) |
| "Only shops above 5,000." | `HAVING` | [3](#sql-grouping/h-where-or-having-before-or-after-the-piles) |
| "Who has heard nothing from us?" | `NOT EXISTS` | [4](#sql-subqueries/h-not-exists-is-there-no-such-row) |
| "Which are dearer than the average?" | A query in brackets | [4](#sql-subqueries/h-a-question-inside-a-question) |
| "The newest one of each person." | `ROW_NUMBER` | [5](#sql-windows/h-row-number-number-the-rows-of-each-group) |
| "How much was in the box after each line?" | `SUM ... OVER` | [5](#sql-windows/h-a-running-total-the-book-line-by-line) |
| "Change the date of these two." | `UPDATE` in a transaction | [6](#sql-change/h-a-transaction-try-it-and-take-it-back) |
| "Can we store this, too?" | A model first, then a table | [7](#sql-modelling/h-begin-with-questions-not-with-tables) |
| "Why are there three phone numbers?" | Normal forms | [8](#sql-normal-forms/h-who-decides-this-value) |
| "What did it cost in August?" | Two dates in each row | [9](#sql-history/h-one-row-for-each-price-with-two-dates) |
| "One sheet for the whole year, please." | A star schema | [10](#sql-star/h-tables-for-work-and-tables-for-questions) |

Did you notice the small words? "Also those without" means a left join. "Each" means groups or a window. "Nobody" and "nothing" mean `NOT EXISTS`.

## One query with everything in it

You rarely need all parts at the same time. But they always stand in this order:

```sql
SELECT c.id, c.name,
       COUNT(*)     AS orders,
       SUM(o.price) AS total
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.price > 0
GROUP BY c.id, c.name
HAVING SUM(o.price) > 1000
ORDER BY total DESC, c.id
LIMIT 3;
```

| id | name | orders | total |
|---|---|---|---|
| 4 | Geeta | 2 | 8450 |
| 8 | Radha | 1 | 6900 |
| 1 | Raju | 1 | 4200 |

Is that the whole truth? Babu has 4,200, too. `LIMIT 3` has cut him off, and it says nothing about it. If you want to be fair, write `FETCH FIRST 3 ROWS WITH TIES` and sort only by the total.

More about it: [the first three rows](#sql-select/h-the-first-three-rows-and-what-about-the-fourth).

## The order in which it works

You write `SELECT` first. But the database begins somewhere else. This drawing shows the order of the steps:

```mermaid
flowchart TB
  A["FROM and JOIN<br/>get the rows"] --> B["WHERE<br/>keep some rows"]
  B --> C["GROUP BY<br/>make piles"]
  C --> D["HAVING<br/>keep some piles"]
  D --> E["SELECT<br/>choose and calculate"]
  E --> F["ORDER BY<br/>sort"]
  F --> G["LIMIT<br/>cut off"]
```

This order explains three messages that everybody meets:

- **A new name doesn't work in `WHERE`.** The name is made in `SELECT`, and that comes later.
- **`SUM` doesn't work in `WHERE`.** The piles don't exist yet. Use `HAVING`.
- **A window doesn't work in `WHERE`.** Windows are calculated together with `SELECT`. Number the rows in a `WITH` step first, and then filter.

In `ORDER BY`, the new name works. Now you know why. The story to it: [the written order and the real order](#sql-select/h-the-written-order-and-the-real-order).

## Conditions that you can copy

These are the parts for `WHERE`:

| You want | You write | Take care |
|---|---|---|
| Equal, not equal | `status = 'ready'`, `status <> 'ready'` | Text in single quotes |
| One of several | `status IN ('ready', 'cutting')` | |
| From and to | `price BETWEEN 800 AND 900` | Both ends belong to it |
| All of November | `day >= '2026-11-01' AND day < '2026-12-01'` | It also works with a time |
| Begins with L | `name LIKE 'L%'` | The `%` means "anything or nothing" |
| Empty, not empty | `roll_id IS NULL`, `roll_id IS NOT NULL` | Never `= NULL` |
| Different, and empty counts | `colour IS DISTINCT FROM 'red'` | |
| Two ways, one shop | `shop = 'Station' AND (a OR b)` | Always write the brackets |

The last line is the most expensive one. Without brackets, `AND` comes before `OR`. Then you get rows from other shops, and no message. See [AND, OR and the brackets that save you](#sql-select/h-and-or-and-the-brackets-that-save-you).

## The empty field, in ten places

An empty field is called `NULL`. It isn't zero, and it isn't an empty text. It means "we don't know". That's why it behaves in its own way:

| Where | What happens with the empty field |
|---|---|
| `hours = NULL` | No rows. The answer is "unknown", never "true" |
| `colour <> 'red'` | The empty ones are missing, too |
| `NOT IN (1, 2, NULL)` | No rows at all |
| `price + NULL` | Empty |
| `COUNT(*)` and `COUNT(hours)` | 12 and 10. The second one counts only filled fields |
| `AVG(hours)` | Divides by 10, not by 12 |
| `SUM` of no rows | Empty, not 0. Write `COALESCE(SUM(...), 0)` |
| `GROUP BY roll_id` | All empty ones are in one group |
| `ORDER BY` | Last in PostgreSQL, first in Azure SQL |
| `CHECK (price > 0)` | Lets it in! Add `NOT NULL` |

Remember one sentence, and you can work out most of these: "unknown" isn't "true". `WHERE` and `ON` keep only what is true. A `CHECK` refuses only what is false.

The best stories are in chapter 1, [Why the dress was on no list](#sql-select/h-why-the-dress-was-on-no-list), and in chapter 4, [NOT IN and the empty field](#sql-subqueries/h-not-in-and-the-empty-field).

## Which join do I need?

You need something from a second table. Then two questions are enough:

```mermaid
flowchart TB
  A{"Do you show<br/>its columns?"} -->|"yes"| B{"May a row<br/>get lost?"}
  A -->|"no"| C{"With a<br/>partner?"}
  B -->|"yes"| D["JOIN"]
  B --->|"no"| E["LEFT JOIN"]
  C -->|"yes"| F["EXISTS"]
  C --->|"no"| G["NOT EXISTS"]
```

Here's the proof with our 12 orders:

| Query | Rows | Why |
|---|---|---|
| `orders JOIN customers` | 12 | Each order has exactly one customer |
| `orders JOIN rolls` | 10 | Two orders have no roll |
| `orders LEFT JOIN rolls` | 12 | They stay, with an empty colour |
| `orders JOIN payments` | 15 | Some orders have two payments, and one has none |
| `orders CROSS JOIN customers` | 120 | Each order meets each customer |

So count the rows after each new join. If the number has changed, you should know why.

One more trap: after a `LEFT JOIN`, a condition on the right table in `WHERE` throws the empty rows out again. Put the condition into `ON`, or allow the empty side. See [The filter that undoes your LEFT JOIN](#sql-joins/h-the-filter-that-undoes-your-left-join).

## Who has heard nothing?

"Nobody", "never", "without": for these words, take `NOT EXISTS`. It asks for each row: "Is there no such partner?"

```sql
SELECT o.id, c.name, o.garment
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.shop = 'Old Market'
  AND o.status <> 'collected'
  AND NOT EXISTS (SELECT 1
                  FROM messages m
                  WHERE m.order_id = o.id)
ORDER BY o.id;
```

| id | name | garment |
|---|---|---|
| 105 | Babu | Suit |
| 111 | Sonu | Shirt |

Why not `NOT IN`? One message has an empty `order_id`. With `NOT IN`, this one empty field makes the whole list empty. Then it looks as if everybody had been told.

- **`IN`:** good for a short, fixed list that has no empty field.
- **`EXISTS`:** good for "is there one?". It never doubles a row.
- **`JOIN`:** only if you want to show something from the other table.

The whole story: [IN, EXISTS or JOIN: what decides](#sql-subqueries/h-in-exists-or-join-what-decides).

## Why is my sum too high?

Nearly always, it's this: one order has two payments. The join makes two rows from it, and the price is counted twice. In a list, you'd see it. In a sum, you don't.

The repair always has the same form. First make the many side small, then join:

```sql
WITH paid AS (
  SELECT order_id, SUM(amount) AS amount
  FROM payments
  GROUP BY order_id
)
SELECT o.shop,
       SUM(o.price)                               AS total,
       SUM(o.price) - COALESCE(SUM(p.amount), 0)  AS still_open
FROM orders o
LEFT JOIN paid p ON p.order_id = o.id
GROUP BY o.shop
ORDER BY o.shop;
```

| shop | total | still_open |
|---|---|---|
| Lake Road | 15350 | 150 |
| Old Market | 11650 | 5300 |
| Station | 2350 | 400 |

How do you prove it? Add up the totals: 15,350 + 11,650 + 2,350 = 29,350. Then ask the table `orders` alone for its sum. If both are the same, nothing was counted twice, and nothing got lost.

More: [Add up first, then join](#sql-grouping/h-add-up-first-then-join).

## Counting and adding up

Small differences, and each of them has already ruined a report:

| You write | You get | With our 12 orders |
|---|---|---|
| `COUNT(*)` | All rows | 12 |
| `COUNT(hours)` | Rows in which the field is filled | 10 |
| `COUNT(DISTINCT customer_id)` | Different values | 10 |
| `COUNT(*) FILTER (WHERE price >= 4000)` | Only some of the rows | 4 |
| `AVG(price)` | The average. A few big values pull it up | 2445.83 |
| `SUM(price) / COUNT(*)` | A whole number. The rest is cut off | 2445 |

And four short rules:

- Each column in `SELECT` stands in `GROUP BY`, or it's inside a function such as `SUM`.
- `WHERE` filters rows before the piles. `HAVING` filters the piles.
- Group by the number of a person, not by the name. There are two customers called Raju.
- Never take the average of averages. Add up everything, and then divide once.

More: [What does COUNT really count?](#sql-grouping/h-what-does-count-really-count)

## Windows on one card

A group makes one row out of many. A window looks at many rows, and **keeps them all**.

| You want | You write |
|---|---|
| The total beside each row | `SUM(amount) OVER ()` |
| The total of each clerk | `SUM(amount) OVER (PARTITION BY clerk)` |
| A running total | `SUM(amount) OVER (ORDER BY booked_at, id)` |
| The last three rows | `SUM(amount) OVER (ORDER BY id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)` |
| The row before, the row after | `LAG(amount) OVER (ORDER BY id)`, `LEAD(amount) OVER (ORDER BY id)` |
| Numbers 1, 2, 3, 4 | `ROW_NUMBER()` |
| Equal values share a place: 1, 2, 2, 4 | `RANK()` |
| The same without a gap: 1, 2, 2, 3 | `DENSE_RANK()` |

The pattern that you'll need most often is "the newest row of each group":

```sql
WITH numbered AS (
  SELECT id, clerk, amount,
         ROW_NUMBER() OVER (PARTITION BY clerk
                            ORDER BY booked_at DESC, id DESC) AS rn
  FROM cash
)
SELECT clerk, id, amount
FROM numbered
WHERE rn = 1
ORDER BY clerk;
```

Look at the `id` at the end of the `ORDER BY`. Two lines in the cash book have the same time. Without the `id`, chance decides which one is newer. In a running total, both of them would show the same balance. See [Two payments in the same minute](#sql-windows/h-two-payments-in-the-same-minute).

## Change data in five steps

One forgotten `WHERE`, and every row has changed. So always go the same way:

1. Write a `SELECT` with your condition. Count the rows, and look at them.
2. Open a transaction with `BEGIN`.
3. Change the `SELECT` into an `UPDATE` or a `DELETE`. Keep the same `WHERE`.
4. Read the number in the answer. Is it the number from step 1?
5. Yes: `COMMIT`. No: `ROLLBACK`, and nothing has happened.

```sql
BEGIN;

UPDATE orders
SET status = 'collected'
WHERE id = 107
RETURNING id, garment, status;

COMMIT;
```

- `RETURNING` shows each row that has changed. Here it's one row: order 107, the kurta.
- After `COMMIT`, there's no way back, except from a copy.
- Often it's better to mark a row than to delete it. `status = 'cancelled'` keeps the past.
- A command that may be sent twice must not do harm. "Set it to 200" is safe. "Add 200" isn't.

More: [Look first, then change](#sql-change/h-look-first-then-change).

## Design a table

Before you write `CREATE TABLE`, ask these questions, in this order:

| Question | What you decide with it |
|---|---|
| Which questions must the tables answer? | What you need at all |
| What are the things in the story? | Mostly one table for each |
| One row is one what? | Say it as a sentence, for each table |
| Can one have many of the other? | The link belongs to the many side |
| Can both have many? | A third table in the middle |
| To whom does this value belong? | A quantity belongs to the pair, not to one side |
| Must it be there? | `NOT NULL`, or it may be empty |
| Can I calculate it? | Then don't store it |

A small table that uses all the guards:

```sql
CREATE TABLE booking_items (
  booking_id int NOT NULL REFERENCES bookings (id),
  item_id    int NOT NULL REFERENCES items (id),
  quantity   int NOT NULL CHECK (quantity > 0),
  day_price  int NOT NULL CHECK (day_price >= 0),
  PRIMARY KEY (booking_id, item_id)
);
```

Read it aloud: "One row is one item in one booking." `REFERENCES` is the foreign key: the booking must exist. The primary key has two columns, so no item can be in the same booking twice.

For money, take whole numbers or `numeric`, never `real` or `float`. More: [One row is one what?](#sql-modelling/h-one-row-is-one-what)

## Three questions for the normal forms

Take a list that's a bit untidy. Ask three questions about it:

| Form | The question | If the answer is no |
|---|---|---|
| First | Is there only one value in each field? | Make a row for each value |
| Second | Does each value need the **whole** key? | Move it to the table of the part that decides |
| Third | Does each value depend **only** on the key? | Move it to a table of its own |

An example for the third one: a bill has a dealer, and the dealer has a phone number. The number doesn't belong to the bill. It belongs to the dealer. If it stands on thirty bills, one day there are three different numbers.

How do you notice it? The same fact stands in many rows. Then three things go wrong: you change it in one place only, you can't enter it without something else, or you lose it when you delete something else.

May a copy ever be right? Yes, when it's a different fact. The price **on the bill** is what was paid on that day. It must not change when the price list changes. See [When a copy is right](#sql-normal-forms/h-when-a-copy-is-right).

## Two dates keep the history

Never paint over a price. Close the old row, and open a new one. In each row stand two dates: the first day, and the first day on which it's no longer true.

```sql
SELECT price
FROM prices
WHERE garment_id = 3
  AND valid_from <= DATE '2026-08-01'
  AND (valid_to > DATE '2026-08-01' OR valid_to IS NULL);
```

This is the condition for every question about a day. Learn it by heart: *from is on or before the day, and until is after it, or empty.*

- An empty `valid_to` means: true until further notice.
- The end of the old row and the start of the new one are the **same** day. So there's no hole.
- Don't use `BETWEEN` here. On the day of a change, it finds two prices.
- In interviews, this is called **type 2**. Type 1 paints over the old value. Type 3 keeps one old value in a second column.

More: [Until, but not including](#sql-history/h-until-but-not-including).

## The star on one card

Tables for work are made for changing. Tables for questions are made for adding up. In the middle stands a **fact table** with numbers. Around it stand the **dimensions** with words: which day, which shop, which garment.

Then each question has the same form:

```sql
SELECT d.month, s.name AS shop, SUM(f.amount) AS total
FROM fact_sales f
JOIN dim_date d ON d.day = f.day
JOIN dim_shop s ON s.shop_key = f.shop_key
GROUP BY d.month, s.name
ORDER BY d.month, s.name;
```

Build it in four steps:

1. Choose the work that you want to measure, for example the sales.
2. Say what one row is. Take the smallest thing that you have.
3. Choose the words around it.
4. Choose the numbers.

And three warnings:

- Never join two fact tables directly. Add up each one alone, and then join the sums.
- A month without sales isn't in the facts. Begin with the calendar and a `LEFT JOIN`.
- After loading, compare the number of rows and the sum with the source.

More: [Four steps, and the first word is "one"](#sql-star/h-four-steps-and-the-first-word-is-one).

## Ten messages, and what they mean

A message is good news. The database has noticed something. These are the ones that you'll meet most often:

| The database says | It usually means |
|---|---|
| column "ready" does not exist | The quotes around a text are missing, or you used double quotes |
| column "total" does not exist | The new name isn't known yet in `WHERE` or `HAVING` |
| column reference "id" is ambiguous | Both tables have an `id`. Write `o.id` |
| must appear in the GROUP BY clause | This column has no single value for the pile |
| aggregate functions are not allowed in WHERE | Use `HAVING` |
| window functions are not allowed in WHERE | Number the rows in a `WITH` step first |
| more than one row returned by a subquery | You wrote `=`, but there are several. Use `IN` |
| duplicate key value violates unique constraint | This row is already there |
| violates foreign key constraint | The partner doesn't exist, or somebody still needs this row |
| current transaction is aborted | An error came before. Write `ROLLBACK` and begin again |

Read the message from the back. The word in quotes is mostly the place where you should look.

## Eight mistakes without a message

These are the dangerous ones. You get an answer, and it looks fine:

| You see | Probably | Look here |
|---|---|---|
| Too few rows | An empty field in a condition, or a `JOIN` instead of a `LEFT JOIN` | Count before and after |
| No rows, "nobody" | `NOT IN` with an empty field | Use `NOT EXISTS` |
| Rows from other shops | `AND` and `OR` without brackets | Write the brackets |
| The same row twice | A join with a "many" side | Use `EXISTS`, or make that side small first |
| A sum that's too high | The same, but you can't see it | Compare with the sum of one table alone |
| All rows from an `IN` | The column in the brackets came from outside | Write short names: `m.order_id` |
| The same balance twice | Two rows have the same time | Add the `id` to the `ORDER BY` |
| `UPDATE 16` | The `WHERE` is missing | `ROLLBACK`, if you still can |

What helps against all of them? Know one thing before you look. One name that must be there, or one sum that you've got from another place.

## PostgreSQL and Azure SQL, side by side

Most of this page is the same in both. These are the words that are different:

| You want | PostgreSQL | Azure SQL and SQL Server |
|---|---|---|
| The first 3 rows | `LIMIT 3` | `SELECT TOP (3) ...` |
| Empty fields when sorting | Last | First |
| A count with a condition | `COUNT(*) FILTER (WHERE ...)` | `COUNT(CASE WHEN ... THEN 1 END)` |
| The average of whole numbers | `AVG(price)` | `AVG(1.0 * price)`, or the rest is cut off |
| The month of a date | `date_trunc('month', day)` | `DATETRUNC(month, day)` |
| Days between two dates | `to_day - from_day` | `DATEDIFF(day, from_day, to_day)` |
| Start a transaction | `BEGIN` | `BEGIN TRANSACTION` |
| See the changed rows | `RETURNING id` | `OUTPUT inserted.id` |
| Add it, or change it | `ON CONFLICT` | `MERGE`, or two steps in a transaction |
| The database counts the key | `GENERATED ALWAYS AS IDENTITY` | `IDENTITY(1,1)` |
| Text | `text` | `nvarchar(100)`, with a length that fits |
| True or false | `boolean` | `bit` |
| Empty values in a `UNIQUE` column | Many are allowed | Only one is allowed |

`DATETRUNC` works in Azure SQL Database, and in SQL Server from version 2022 on.

Which one should you learn? The one that your team uses. The thinking is the same, and that's the larger part.

## Five questions before you send it

Neha has written this at the very bottom of her sheet, and drawn a box around it:

1. Can I say the question in one sentence? Is it still the question that they asked?
2. What is one row of my answer?
3. Do I know why it has this number of rows?
4. Which name or which sum do I know already, and does it agree?
5. Who will do something because of this answer? Have I told them what it doesn't show?

These five need no SQL at all. That's why they're so easily forgotten.

## Check your understanding

**1. A list should show all customers without an order. It's empty. What do you check first?**

<details><summary>Show answer</summary>

Is there a `NOT IN` in the query, and can the inner column be empty? One empty field is enough to make the whole list empty. Take `NOT EXISTS`. And think of one customer who must be on the list.

</details>

**2. After a new join, the sum is higher than before. Why?**

<details><summary>Show answer</summary>

One row has found several partners, so its value is counted several times. First add up the other table, so that it has only one row for each partner. Then join.

</details>

**3. You need the newest payment of each customer. Which tool do you take?**

<details><summary>Show answer</summary>

`ROW_NUMBER` with `PARTITION BY` for the customer, sorted from new to old, and with the `id` as the last column. Do that in a `WITH` step. Then keep only the rows with number 1.

</details>

**4. The answer to your command is `UPDATE 16`, and you expected 2. What now?**

<details><summary>Show answer</summary>

Is the transaction still open? Then write `ROLLBACK`, and nothing has happened. If it's saved already, stop, tell somebody, and bring back only the lost values from a copy.

</details>

## Key takeaways

Ten o'clock. Neha puts the sheet on Nisha's desk. It's full, up to the edge, and on one corner there's a bit of jam.

Nisha asks for an hour. About the bride, the red silk, the 500 rupees, the sixteen orders. Then she puts her pen down and says that this was everything.

> **Neha:** "Everything? But we haven't used the sheet at all!"
>
> **Nisha:** "You haven't. You didn't look at it once."

Neha looks down. It's true. The sheet lies there as she put it down, with the calendar side up.

> **Nisha:** "But I'd like to copy it."

- First listen to the sentence, then choose the tool.
- "Unknown" isn't "true". That explains most empty lists.
- Count the rows after each join.
- Make the many side small first, and then add up.
- Look first, then change, and always in a transaction.
- One row is one what? Ask it for each table and for each answer.
- Know one thing before you look.

The best cheat sheet is the one that you've written yourself. So take an empty sheet, and try it.

## Next steps

- Write your own sheet, without looking. Then compare it with this page. What's missing is your next chapter.
- Not sure where to begin? [The map of the ten chapters](#sql-story/h-the-map-of-the-ten-chapters) shows what comes before what.
- Practise with a harder one: [the newest row of each group](#labs/lab-sql-latest-row), or [the join that multiplies](#labs/lab-sql-join-multiplies).
- Say it aloud: [eighteen interview questions](#sql-interview-tier1) about filters, joins, groups and windows, and [eighteen more](#sql-interview-tier2) about changing data and designing tables.
- Is the answer right, but slow? Then go on with [Indexing](#db-indexing).

## Sources

- PostgreSQL documentation: [SELECT](https://www.postgresql.org/docs/current/sql-select.html)
- PostgreSQL documentation: [Window functions](https://www.postgresql.org/docs/current/tutorial-window.html)
- PostgreSQL documentation: [Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
- Microsoft Learn: [Transact-SQL reference](https://learn.microsoft.com/en-us/sql/t-sql/language-reference)
- Microsoft Learn: [Unique constraints and check constraints](https://learn.microsoft.com/en-us/sql/relational-databases/tables/unique-constraints-and-check-constraints)
- Microsoft Learn: [DATETRUNC](https://learn.microsoft.com/en-us/sql/t-sql/functions/datetrunc-transact-sql)
